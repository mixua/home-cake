package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"time"
)

const answerLimit = 64 << 10

// post надсилає запит і розбирає JSON. Адреса Telegram містить токен, тому в помилку вона не потрапляє.
func post(ctx context.Context, c *http.Client, to, contentType string, body []byte, out any) (int, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, to, bytes.NewReader(body))
	if err != nil {
		return 0, errors.New("некоректна адреса")
	}
	req.Header.Set("Content-Type", contentType)
	res, err := c.Do(req)
	if err != nil {
		var u *url.Error
		if errors.As(err, &u) {
			err = u.Err
		}
		return 0, err
	}
	defer res.Body.Close()
	if err := json.NewDecoder(io.LimitReader(res.Body, answerLimit)).Decode(out); err != nil {
		return res.StatusCode, fmt.Errorf("відповідь не JSON, HTTP %d", res.StatusCode)
	}
	return res.StatusCode, nil
}

type turnstile struct {
	client            *http.Client
	url, secret, host string
}

// check підтверджує, що форму заповнила людина саме на нашому сайті.
func (t *turnstile) check(ctx context.Context, token string) (bool, error) {
	ctx, stop := context.WithTimeout(ctx, 4*time.Second)
	defer stop()
	var a struct {
		Success  bool     `json:"success"`
		Hostname string   `json:"hostname"`
		Action   string   `json:"action"`
		Codes    []string `json:"error-codes"`
	}
	form := url.Values{"secret": {t.secret}, "response": {token}}.Encode()
	code, err := post(ctx, t.client, t.url, "application/x-www-form-urlencoded", []byte(form), &a)
	if err != nil {
		return false, err
	}
	for _, c := range a.Codes {
		// це наша несправність, а не відвідувача
		if c == "missing-input-secret" || c == "invalid-input-secret" || c == "internal-error" {
			return false, fmt.Errorf("turnstile: %s", c)
		}
	}
	return code == http.StatusOK && a.Success && a.Hostname == t.host && a.Action == "order", nil
}

type telegram struct {
	client     *http.Client
	api, token string
	chat       int64
}

// send надсилає текст без parse_mode, тож розмітка у введеному людиною не спрацює.
func (t *telegram) send(ctx context.Context, text string, typed []entity) error {
	ctx, stop := context.WithTimeout(ctx, 5*time.Second)
	defer stop()
	body, err := json.Marshal(map[string]any{
		"chat_id":              t.chat,
		"text":                 text,
		"entities":             typed,
		"link_preview_options": map[string]bool{"is_disabled": true},
	})
	if err != nil {
		return err
	}
	for try := 1; ; try++ {
		var a struct {
			OK          bool   `json:"ok"`
			Description string `json:"description"`
			Parameters  struct {
				RetryAfter int   `json:"retry_after"`
				Migrate    int64 `json:"migrate_to_chat_id"`
			} `json:"parameters"`
		}
		code, err := post(ctx, t.client, t.api+"/bot"+t.token+"/sendMessage", "application/json", body, &a)
		if err == nil && code == http.StatusOK && a.OK {
			return nil
		}
		// Після обриву зв’язку не повторюємо: повідомлення могло дійти, вийшов би дублікат.
		if code != http.StatusTooManyRequests && code < 500 || try == 2 {
			if err != nil {
				return err
			}
			if a.Parameters.Migrate != 0 {
				return errors.New("група стала супергрупою, оновіть TELEGRAM_CHAT_ID")
			}
			return fmt.Errorf("telegram: HTTP %d, %s", code, a.Description)
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(time.Duration(max(1, a.Parameters.RetryAfter)) * time.Second):
		}
	}
}
