// Сервіс приймає замовлення з форми сайту й надсилає копію в закриту групу Telegram.
// Замовлень не зберігає, команд із Telegram не приймає.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"regexp"
	"strconv"
	"strings"
	"syscall"
	"time"
	_ "time/tzdata"
)

const bodyLimit = 16 << 10

type server struct {
	log     *slog.Logger
	catalog *Catalog
	origin  string
	hops    int
	zone    *time.Location
	now     func() time.Time
	perIP   *limiter
	total   *limiter
	human   *turnstile
	chat    *telegram
}

func (s *server) handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, _ *http.Request) { reply(w, http.StatusOK, "") })
	mux.HandleFunc("OPTIONS /order", s.preflight)
	mux.HandleFunc("POST /order", s.order)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Cache-Control", "no-store")
		h.Set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
		h.Set("Vary", "Origin")
		if r.Header.Get("Origin") == s.origin {
			h.Set("Access-Control-Allow-Origin", s.origin)
		}
		mux.ServeHTTP(w, r)
	})
}

func (s *server) preflight(w http.ResponseWriter, r *http.Request) {
	if r.Header.Get("Origin") != s.origin {
		w.WriteHeader(http.StatusForbidden)
		return
	}
	h := w.Header()
	h.Set("Access-Control-Allow-Methods", "POST")
	h.Set("Access-Control-Allow-Headers", "Content-Type")
	h.Set("Access-Control-Max-Age", "3600")
	w.WriteHeader(http.StatusNoContent)
}

// order: спершу дешеві перевірки, потім звернення до інших сервісів.
func (s *server) order(w http.ResponseWriter, r *http.Request) {
	id := ""
	// У журнал ідуть лише номер і код: жодних імен, телефонів, побажань та IP.
	refuse := func(status int, code string, err error) {
		level, args := slog.LevelInfo, []any{"result", code, "order", id}
		if err != nil {
			level, args = slog.LevelError, append(args, "error", err.Error())
		}
		s.log.Log(r.Context(), level, "замовлення відхилено", args...)
		reply(w, status, code)
	}
	now := s.now().In(s.zone)
	if r.Header.Get("Origin") != s.origin {
		refuse(http.StatusForbidden, "origin", nil)
		return
	}
	if ct, _, _ := strings.Cut(r.Header.Get("Content-Type"), ";"); !strings.EqualFold(strings.TrimSpace(ct), "application/json") {
		refuse(http.StatusUnsupportedMediaType, "type", nil)
		return
	}
	if !s.perIP.allow(clientKey(r, s.hops), now) {
		var err error
		if s.perIP.overflow(now, time.Hour) {
			err = errors.New("таблиця адрес заповнена, схоже на атаку")
		}
		refuse(http.StatusTooManyRequests, "rate", err)
		return
	}
	var o Order
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, bodyLimit))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&o); err != nil {
		var big *http.MaxBytesError
		if errors.As(err, &big) {
			refuse(http.StatusRequestEntityTooLarge, "size", nil)
		} else {
			refuse(http.StatusBadRequest, "json", nil)
		}
		return
	}
	if _, err := dec.Token(); err != io.EOF {
		refuse(http.StatusBadRequest, "json", nil)
		return
	}
	text, typed, err := s.catalog.message(&o, now, s.origin)
	if idRe.MatchString(o.ID) {
		id = o.ID
	}
	if err != nil {
		refuse(http.StatusUnprocessableEntity, "field:"+err.Error(), nil)
		return
	}
	if o.Token == "" || len(o.Token) > 2048 {
		refuse(http.StatusForbidden, "human", nil)
		return
	}
	ok, err := s.human.check(r.Context(), o.Token)
	if err != nil {
		refuse(http.StatusBadGateway, "human-check", err)
		return
	}
	if !ok {
		refuse(http.StatusForbidden, "human", nil)
		return
	}
	// Загальну межу рахуємо після перевірки, щоб бот не вичерпав її замість людей.
	if !s.total.allow("", now) {
		refuse(http.StatusTooManyRequests, "total", errors.New("забагато замовлень за годину"))
		return
	}
	// Відвідувач міг закрити сторінку: перевірене замовлення все одно доставляємо.
	if err := s.chat.send(context.WithoutCancel(r.Context()), text, typed); err != nil {
		refuse(http.StatusBadGateway, "telegram", err)
		return
	}
	s.log.Info("замовлення передано", "result", "sent", "order", id)
	reply(w, http.StatusOK, "")
}

func reply(w http.ResponseWriter, status int, code string) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]any{"ok": code == "", "error": code})
}

var tokenRe = regexp.MustCompile(`^\d+:[A-Za-z0-9_-]{30,}$`)

// secret читає секрет із файла: змінні середовища видно в налаштуваннях контейнера.
func secret(name string) (string, error) {
	path := os.Getenv(name)
	if path == "" {
		return "", fmt.Errorf("не задано %s", name)
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		return "", fmt.Errorf("%s: %w", name, err)
	}
	v := strings.TrimSpace(string(raw))
	if v == "" {
		return "", fmt.Errorf("%s: файл порожній", name)
	}
	return v, nil
}

func env(name, def string) string {
	if v := os.Getenv(name); v != "" {
		return v
	}
	return def
}

// configure не дає запуститися з неповними налаштуваннями: без захисту сервіс не працює.
func configure(log *slog.Logger) (*server, error) {
	catalog, err := loadCatalog(env("CATALOG", "/catalog.js"))
	if err != nil {
		return nil, err
	}
	origin := os.Getenv("SITE_ORIGIN")
	site, err := url.Parse(origin)
	if err != nil || site.Host == "" || origin != site.Scheme+"://"+site.Host || (site.Scheme != "https" && site.Hostname() != "localhost") {
		return nil, errors.New("SITE_ORIGIN має бути адресою сайту без шляху, наприклад https://example.com")
	}
	token, err := secret("TELEGRAM_TOKEN_FILE")
	if err != nil {
		return nil, err
	}
	if !tokenRe.MatchString(token) {
		return nil, errors.New("TELEGRAM_TOKEN_FILE: це не схоже на токен бота")
	}
	key, err := secret("TURNSTILE_SECRET_FILE")
	if err != nil {
		return nil, err
	}
	chat, err := strconv.ParseInt(os.Getenv("TELEGRAM_CHAT_ID"), 10, 64)
	if err != nil || chat >= 0 {
		return nil, errors.New("TELEGRAM_CHAT_ID має бути від’ємним числом: це номер групи")
	}
	hops, err := strconv.Atoi(env("PROXY_HOPS", "0"))
	if err != nil || hops < 0 || hops > 5 {
		return nil, errors.New("PROXY_HOPS має бути від 0 до 5")
	}
	zone, err := time.LoadLocation("Europe/Kyiv")
	if err != nil {
		return nil, err
	}
	client := &http.Client{
		Timeout: 6 * time.Second,
		// Переходів не чекаємо: так токен не потрапить на іншу адресу.
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}
	return &server{
		log: log, catalog: catalog, origin: origin, hops: hops, zone: zone, now: time.Now,
		perIP: newLimiter(10, 10*time.Minute, 10000),
		total: newLimiter(60, time.Hour, 1),
		human: &turnstile{client, env("TURNSTILE_URL", "https://challenges.cloudflare.com/turnstile/v0/siteverify"), key, site.Hostname()},
		chat:  &telegram{client, env("TELEGRAM_API", "https://api.telegram.org"), token, chat},
	}, nil
}

func main() {
	log := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{
		ReplaceAttr: func(_ []string, a slog.Attr) slog.Attr {
			if a.Key == slog.LevelKey { // так рівень розуміє Google Cloud Logging
				a.Key = "severity"
			}
			return a
		},
	}))
	s, err := configure(log)
	if err != nil {
		log.Error("не запущено", "error", err.Error())
		os.Exit(1)
	}
	srv := &http.Server{
		Addr: env("LISTEN", ":"+env("PORT", "8080")), Handler: s.handler(),
		ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second,
		WriteTimeout: 20 * time.Second, IdleTimeout: time.Minute, MaxHeaderBytes: 16 << 10,
		ErrorLog: slog.NewLogLogger(slog.DiscardHandler, slog.LevelError), // там бувають IP
	}
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGTERM, syscall.SIGINT)
	defer stop()
	done := make(chan struct{})
	go func() {
		defer close(done)
		<-ctx.Done()
		end, cancel := context.WithTimeout(context.Background(), 9*time.Second)
		defer cancel()
		_ = srv.Shutdown(end)
	}()
	log.Info("запущено")
	if err := srv.ListenAndServe(); !errors.Is(err, http.ErrServerClosed) {
		log.Error("зупинено", "error", err.Error())
		os.Exit(1)
	}
	<-done
}
