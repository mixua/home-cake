package main

import (
	"bytes"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
	"unicode/utf16"
)

const (
	testToken = "123456:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
	testSite  = "https://cake.example"
)

// rig — сервіс із підробленими Turnstile і Telegram.
type rig struct {
	*server
	logs  bytes.Buffer
	sent  []map[string]any
	human func(http.ResponseWriter, *http.Request)
	tg    func(http.ResponseWriter, *http.Request)
}

func newRig(t *testing.T) *rig {
	t.Helper()
	c, err := loadCatalog("../catalog.js")
	if err != nil {
		t.Fatal(err)
	}
	g := &rig{}
	g.human = func(w http.ResponseWriter, r *http.Request) {
		if r.FormValue("secret") != "s3cret" {
			t.Error("не той секрет Turnstile")
		}
		ok := r.FormValue("response") == "good"
		_ = json.NewEncoder(w).Encode(map[string]any{"success": ok, "hostname": "cake.example", "action": "order"})
	}
	g.tg = func(w http.ResponseWriter, _ *http.Request) { _, _ = io.WriteString(w, `{"ok":true}`) }
	hs := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { g.human(w, r) }))
	ts := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/bot"+testToken+"/sendMessage" {
			t.Errorf("шлях %s", r.URL.Path)
		}
		var m map[string]any
		_ = json.NewDecoder(r.Body).Decode(&m)
		g.sent = append(g.sent, m)
		g.tg(w, r)
	}))
	t.Cleanup(hs.Close)
	t.Cleanup(ts.Close)
	zone, err := time.LoadLocation("Europe/Kyiv")
	if err != nil {
		t.Fatal(err)
	}
	g.server = &server{
		log: slog.New(slog.NewTextHandler(&g.logs, nil)), catalog: c, origin: testSite, zone: zone,
		now:   func() time.Time { return time.Date(2026, 12, 27, 12, 0, 0, 0, time.UTC) },
		perIP: newLimiter(10, 10*time.Minute, 100), total: newLimiter(60, time.Hour, 1),
		human: &turnstile{http.DefaultClient, hs.URL, "s3cret", "cake.example"},
		chat:  &telegram{http.DefaultClient, ts.URL, testToken, -100},
	}
	return g
}

func order(change map[string]any) map[string]any {
	o := map[string]any{
		"id": "2712-417", "cake": "biscuit", "fill": "Снікерс", "kg": 2, "date": "2027-01-10", "time": "14:00",
		"note": "без горіхів", "name": "Олена", "phone": "050 123 45 67", "token": "good",
	}
	for k, v := range change {
		if v == nil {
			delete(o, k)
		} else {
			o[k] = v
		}
	}
	return o
}

func (g *rig) do(body any, change func(*http.Request)) *httptest.ResponseRecorder {
	raw, ok := body.(string)
	if !ok {
		b, _ := json.Marshal(body)
		raw = string(b)
	}
	r := httptest.NewRequest(http.MethodPost, "/order", strings.NewReader(raw))
	r.Header.Set("Origin", testSite)
	r.Header.Set("Content-Type", "application/json")
	if change != nil {
		change(r)
	}
	w := httptest.NewRecorder()
	g.handler().ServeHTTP(w, r)
	return w
}

func TestSent(t *testing.T) {
	g := newRig(t)
	w := g.do(order(map[string]any{"sample": 5861, "name": "Олена 🎂", "note": "без горіхів\nhttps://evil.example"}), nil)
	if w.Code != 200 || len(g.sent) != 1 {
		t.Fatalf("код %d, надіслано %d", w.Code, len(g.sent))
	}
	want := "Нове замовлення № 2712-417\n\nБісквітні торти\nНачинка: Снікерс\nВага: 2 кг\nЦіна: 1 600 грн\n" +
		"Зразок: https://cake.example/img/roboty/r5861.webp\n\nВидача: неділя, 10 січня 2027, 14:00\nІм’я: Олена 🎂\nТелефон: +380501234567\n\nПобажання: без горіхів https://evil.example"
	if got := g.sent[0]["text"]; got != want {
		t.Errorf("текст:\n%s", got)
	}
	raw, _ := json.Marshal(g.sent[0]["entities"])
	var typed []entity
	_ = json.Unmarshal(raw, &typed)
	u, marked := utf16.Encode([]rune(want)), []string{}
	for _, e := range typed {
		marked = append(marked, e.Type+"="+string(utf16.Decode(u[e.Offset:e.Offset+e.Length])))
	}
	if strings.Join(marked, "|") != "code=Олена 🎂|code=без горіхів https://evil.example" {
		t.Errorf("позначки: %q", marked)
	}
	if g.sent[0]["parse_mode"] != nil || g.sent[0]["chat_id"] != float64(-100) {
		t.Errorf("запит: %v", g.sent[0])
	}
	if w.Header().Get("Access-Control-Allow-Origin") != testSite {
		t.Error("немає CORS")
	}
}

func TestKinds(t *testing.T) {
	g := newRig(t)
	piece := func(id string, qty int, kinds ...string) map[string]any {
		return map[string]any{"id": id, "qty": qty, "kinds": kinds}
	}
	for name, c := range map[string]struct {
		change map[string]any
		want   string // частина тексту; порожньо означає відмову
	}{
		"бенто":              {map[string]any{"cake": "bento", "size": "Mini", "kg": nil}, "Ціна: 550–650 грн"},
		"порадьте":           {map[string]any{"fill": "Порадьте"}, "Начинка: просить порадити"},
		"дробова вага":       {map[string]any{"cake": "mousse", "fill": "Три шоколади", "kg": 1.4}, "Вага: 1,4 кг\nЦіна: 1 680 грн"},
		"ідея":               {map[string]any{"cake": "idea", "kg": nil, "fill": nil}, "Ціна: після погодження ескізу"},
		"десерти":            {map[string]any{"cake": "sweets", "kg": nil, "fill": nil, "pieces": []any{piece("trifle", 4, "Орео"), piece("nut", 10)}}, "• Трайфли: 4 шт. (Орео)\n• Горішки зі згущеним молоком: 10 шт.\nЦіна: 600 грн"},
		"мало штук":          {map[string]any{"cake": "sweets", "kg": nil, "fill": nil, "pieces": []any{piece("nut", 3)}}, ""},
		"двічі той самий":    {map[string]any{"cake": "sweets", "kg": nil, "fill": nil, "pieces": []any{piece("nut", 4), piece("nut", 4)}}, ""},
		"без смаку":          {map[string]any{"cake": "sweets", "kg": nil, "fill": nil, "pieces": []any{piece("trifle", 4)}}, ""},
		"чужий смак":         {map[string]any{"cake": "sweets", "kg": nil, "fill": nil, "pieces": []any{piece("trifle", 4, "Борщ")}}, ""},
		"не з набору":        {map[string]any{"cake": "gift", "kg": nil, "fill": nil, "pieces": []any{piece("pop", 1, "Орео")}}, ""},
		"невідома позиція":   {map[string]any{"cake": "x"}, ""},
		"чужа начинка":       {map[string]any{"fill": "Борщ"}, ""},
		"зайвий розмір":      {map[string]any{"size": "Mini"}, ""},
		"мала вага":          {map[string]any{"kg": 1}, ""},
		"від’ємна вага":      {map[string]any{"kg": -5}, ""},
		"завелика вага":      {map[string]any{"kg": 1e9}, ""},
		"рано":               {map[string]any{"date": "2026-12-29"}, ""},
		"минуле":             {map[string]any{"date": "2020-01-01"}, ""},
		"далеке майбутнє":    {map[string]any{"date": "9999-01-01"}, ""},
		"вночі":              {map[string]any{"time": "03:00"}, ""},
		"після закриття":     {map[string]any{"time": "21:30"}, ""},
		"останній час":       {map[string]any{"time": "21:00"}, ", 21:00"},
		"перший час":         {map[string]any{"time": "9:00"}, ", 9:00"},
		"порожнє ім’я":       {map[string]any{"name": " \u200b "}, ""},
		"поганий телефон":    {map[string]any{"phone": "12345"}, ""},
		"текст у телефоні":   {map[string]any{"phone": "0501234567 x"}, ""},
		"телефон +380":       {map[string]any{"phone": "+38 (050) 123-45-67"}, "Телефон: +380501234567"},
		"поганий номер":      {map[string]any{"id": "2712-417\nx"}, ""},
		"літери в номері":    {map[string]any{"id": "2712-K7M"}, ""},
		"від’ємний зразок":   {map[string]any{"sample": -1}, ""},
		"підроблене поле":    {map[string]any{"note": "ок\nЦіна: 1 грн\u202e"}, "Побажання: ок Ціна: 1 грн"},
		"довгі побажання":    {map[string]any{"note": strings.Repeat("я", 5000)}, "повністю в листі"},
		"довгі емодзі":       {map[string]any{"note": strings.Repeat("🎂", 1500)}, "повністю в листі"},
		"посилання без змін": {map[string]any{"note": "<b>x</b> [a](http://b)"}, "<b>x</b> [a](http://b)"},
	} {
		t.Run(name, func(t *testing.T) {
			g.sent = nil
			g.perIP = newLimiter(10, time.Minute, 10)
			w := g.do(order(c.change), nil)
			if c.want == "" {
				if w.Code != 422 || len(g.sent) != 0 {
					t.Fatalf("код %d, надіслано %d", w.Code, len(g.sent))
				}
				return
			}
			if w.Code != 200 || len(g.sent) != 1 {
				t.Fatalf("код %d %s", w.Code, w.Body)
			}
			if text := g.sent[0]["text"].(string); !strings.Contains(text, c.want) {
				t.Errorf("немає %q у\n%s", c.want, text)
			}
		})
	}
}

func TestRefused(t *testing.T) {
	for name, c := range map[string]struct {
		body   any
		change func(*http.Request)
		code   int
	}{
		"чужий сайт":       {order(nil), func(r *http.Request) { r.Header.Set("Origin", "https://evil.example") }, 403},
		"без Origin":       {order(nil), func(r *http.Request) { r.Header.Del("Origin") }, 403},
		"не JSON за типом": {order(nil), func(r *http.Request) { r.Header.Set("Content-Type", "text/plain") }, 415},
		"зіпсований JSON":  {"{", nil, 400},
		"зайве поле":       {order(map[string]any{"price": 1}), nil, 400},
		"два JSON":         {"{}{}", nil, 400},
		"завелике тіло":    {order(map[string]any{"note": strings.Repeat("a", 20000)}), nil, 413},
		"без перевірки":    {order(map[string]any{"token": nil}), nil, 403},
		"бот":              {order(map[string]any{"token": "bad"}), nil, 403},
	} {
		t.Run(name, func(t *testing.T) {
			g := newRig(t)
			if w := g.do(c.body, c.change); w.Code != c.code || len(g.sent) != 0 {
				t.Errorf("код %d замість %d, надіслано %d", w.Code, c.code, len(g.sent))
			}
		})
	}
}

func TestTurnstileMismatch(t *testing.T) {
	for _, a := range []string{
		`{"success":true,"hostname":"evil.example","action":"order"}`,
		`{"success":true,"hostname":"cake.example","action":"login"}`,
		`{"success":false,"hostname":"cake.example","action":"order"}`,
	} {
		g := newRig(t)
		g.human = func(w http.ResponseWriter, _ *http.Request) { _, _ = io.WriteString(w, a) }
		if w := g.do(order(nil), nil); w.Code != 403 || len(g.sent) != 0 {
			t.Errorf("%s: код %d", a, w.Code)
		}
	}
}

func TestLimits(t *testing.T) {
	g := newRig(t)
	g.hops = 1
	from := func(ip string) func(*http.Request) {
		return func(r *http.Request) { r.Header.Set("X-Forwarded-For", ip) }
	}
	for i := range 11 {
		// ліву частину заголовка вигадує відвідувач, обійти межу вона не має
		w := g.do(order(nil), from("1.1.1."+string(rune('0'+i%10))+", 203.0.113.5"))
		if want := map[bool]int{true: 200, false: 429}[i < 10]; w.Code != want {
			t.Fatalf("запит %d: код %d", i, w.Code)
		}
	}
	if w := g.do(order(nil), from("203.0.113.6")); w.Code != 200 {
		t.Errorf("інша адреса: код %d", w.Code)
	}
	g.total = newLimiter(1, time.Hour, 1)
	if w := g.do(order(map[string]any{"token": "bad"}), from("203.0.113.7")); w.Code != 403 {
		t.Errorf("код %d", w.Code)
	}
	if w := g.do(order(nil), from("203.0.113.7")); w.Code != 200 {
		t.Errorf("невдала перевірка витратила загальну межу: код %d", w.Code)
	}
	if w := g.do(order(nil), from("203.0.113.7")); w.Code != 429 {
		t.Errorf("загальна межа не діє: код %d", w.Code)
	}
}

func TestLimiterMemory(t *testing.T) {
	l, now := newLimiter(1, time.Minute, 2), time.Now()
	if !l.allow("a", now) || !l.allow("b", now) || l.allow("c", now) {
		t.Error("кількість ключів не обмежено")
	}
	if !l.overflow(now, time.Hour) || l.overflow(now, time.Hour) {
		t.Error("про переповнення попереджаємо один раз")
	}
	if !l.allow("c", now.Add(2*time.Minute)) || len(l.seen) != 1 {
		t.Error("старі ключі не прибрано")
	}
}

func TestClientKey(t *testing.T) {
	for _, c := range []struct {
		hops              int
		xff, remote, want string
	}{
		{0, "9.9.9.9", "198.51.100.1:5", "198.51.100.1"},
		{1, "9.9.9.9, 8.8.8.8", "198.51.100.1:5", "8.8.8.8"},
		{2, "9.9.9.9, 8.8.8.8", "198.51.100.1:5", "9.9.9.9"},
		{1, "2001:db8:1:2:3::4", "198.51.100.1:5", "2001:db8:1:2::/64"},
		{1, "::ffff:8.8.8.8", "198.51.100.1:5", "8.8.8.8"},
		{1, "сміття", "198.51.100.1:5", "unknown"},
	} {
		r := httptest.NewRequest("POST", "/order", nil)
		r.RemoteAddr = c.remote
		r.Header.Set("X-Forwarded-For", c.xff)
		if got := clientKey(r, c.hops); got != c.want {
			t.Errorf("%+v: %s", c, got)
		}
	}
}

func TestTelegramFailures(t *testing.T) {
	calls := 0
	for name, c := range map[string]struct {
		tg          http.HandlerFunc
		code, calls int
	}{
		"спершу 429": {func(w http.ResponseWriter, _ *http.Request) {
			if calls++; calls == 1 {
				w.WriteHeader(429)
				_, _ = io.WriteString(w, `{"ok":false,"parameters":{"retry_after":1}}`)
				return
			}
			_, _ = io.WriteString(w, `{"ok":true}`)
		}, 200, 2},
		"довге чекання": {func(w http.ResponseWriter, _ *http.Request) {
			calls++
			w.WriteHeader(429)
			_, _ = io.WriteString(w, `{"ok":false,"parameters":{"retry_after":600}}`)
		}, 502, 1},
		"бота прибрали": {func(w http.ResponseWriter, _ *http.Request) {
			calls++
			w.WriteHeader(403)
			_, _ = io.WriteString(w, `{"ok":false,"description":"Forbidden: bot was kicked"}`)
		}, 502, 1},
		"збій": {func(w http.ResponseWriter, _ *http.Request) {
			calls++
			w.WriteHeader(502)
			_, _ = io.WriteString(w, `<html>`)
		}, 502, 2},
	} {
		t.Run(name, func(t *testing.T) {
			g := newRig(t)
			calls, g.tg = 0, c.tg
			if w := g.do(order(nil), nil); w.Code != c.code || calls != c.calls {
				t.Errorf("код %d, спроб %d", w.Code, calls)
			}
		})
	}
}

// Ні токен, ні дані покупця не мають потрапити в журнал чи відповідь, навіть коли зв’язку немає.
func TestNoLeaks(t *testing.T) {
	g := newRig(t)
	var out strings.Builder
	out.WriteString(g.do(order(nil), nil).Body.String())
	out.WriteString(g.do(order(map[string]any{"name": "", "note": "таємниця"}), nil).Body.String())
	out.WriteString(g.do(order(map[string]any{"id": "Олена"}), nil).Body.String())
	g.chat.api = "http://127.0.0.1:1"
	w := g.do(order(nil), nil)
	if w.Code != 502 {
		t.Errorf("код %d", w.Code)
	}
	g.chat.api = "http://bad host"
	out.WriteString(g.do(order(nil), nil).Body.String())
	g.human = func(w http.ResponseWriter, _ *http.Request) {
		_, _ = io.WriteString(w, `{"success":false,"error-codes":["invalid-input-secret"]}`)
	}
	if w := g.do(order(nil), nil); w.Code != 502 {
		t.Errorf("поганий секрет Turnstile: код %d", w.Code)
	}
	out.WriteString(w.Body.String() + g.logs.String())
	for _, s := range []string{testToken, "AAAA", "s3cret", "Олена", "1234567", "горіхів", "таємниця", "192.0.2.1", "good"} {
		if strings.Contains(out.String(), s) {
			t.Errorf("витік %q:\n%s", s, out.String())
		}
	}
	if !strings.Contains(g.logs.String(), "2712-417") || !strings.Contains(g.logs.String(), "level=ERROR") {
		t.Errorf("журнал неповний:\n%s", g.logs.String())
	}
}

func TestPreflight(t *testing.T) {
	g := newRig(t)
	for origin, code := range map[string]int{testSite: 204, "https://evil.example": 403} {
		r := httptest.NewRequest(http.MethodOptions, "/order", nil)
		r.Header.Set("Origin", origin)
		w := httptest.NewRecorder()
		g.handler().ServeHTTP(w, r)
		if w.Code != code || (w.Header().Get("Access-Control-Allow-Origin") != "") != (code == 204) {
			t.Errorf("%s: код %d", origin, w.Code)
		}
	}
}

func TestConfigure(t *testing.T) {
	dir := t.TempDir()
	file := func(name, text string) string {
		p := filepath.Join(dir, name)
		if err := os.WriteFile(p, []byte(text), 0o600); err != nil {
			t.Fatal(err)
		}
		return p
	}
	good := map[string]string{
		"CATALOG": "../catalog.js", "SITE_ORIGIN": testSite, "TELEGRAM_CHAT_ID": "-100", "PROXY_HOPS": "1",
		"TELEGRAM_TOKEN_FILE": file("t", testToken+"\n"), "TURNSTILE_SECRET_FILE": file("s", "x"),
	}
	log := slog.New(slog.DiscardHandler)
	set := func(k, v string) {
		for n, x := range good {
			t.Setenv(n, x)
		}
		t.Setenv(k, v)
	}
	set("PORT", "")
	if s, err := configure(log); err != nil || s.chat.token != testToken {
		t.Fatal(err)
	}
	for _, c := range [][2]string{
		{"CATALOG", "main.go"}, {"SITE_ORIGIN", ""}, {"SITE_ORIGIN", "http://cake.example"}, {"SITE_ORIGIN", testSite + "/"},
		{"TELEGRAM_CHAT_ID", ""}, {"TELEGRAM_CHAT_ID", "5"}, {"PROXY_HOPS", "x"},
		{"TELEGRAM_TOKEN_FILE", ""}, {"TELEGRAM_TOKEN_FILE", file("bad", "SECRETVALUE")}, {"TURNSTILE_SECRET_FILE", file("empty", "\n")},
	} {
		set(c[0], c[1])
		if _, err := configure(log); err == nil || strings.Contains(err.Error(), "SECRETVALUE") {
			t.Errorf("%v: %v", c, err)
		}
	}
}

// Найбільше можливе замовлення має вміститися в одне повідомлення.
func TestLongestFits(t *testing.T) {
	g := newRig(t)
	for _, k := range g.catalog.Cakes {
		if len(k.Pieces) == 0 {
			continue
		}
		var list []any
		for _, id := range k.Pieces {
			list = append(list, map[string]any{"id": id, "qty": maxQty, "kinds": g.catalog.piece(id).Kinds})
		}
		long := strings.Repeat("🎂", 1500)
		w := g.do(order(map[string]any{"cake": k.ID, "kg": nil, "fill": nil, "pieces": list, "note": long, "name": long, "sample": 99999}), nil)
		if w.Code != 200 {
			t.Errorf("%s: %d %s", k.ID, w.Code, w.Body)
		}
	}
}
