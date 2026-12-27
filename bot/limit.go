package main

import (
	"net"
	"net/http"
	"net/netip"
	"strings"
	"sync"
	"time"
)

// limiter рахує події за ключем у межах вікна. Пам’ять обмежена: коли ключів забагато, нові відхиляємо.
type limiter struct {
	mu     sync.Mutex
	max    int
	window time.Duration
	keys   int
	seen   map[string][]time.Time
	full   time.Time // коли таблиця востаннє була заповнена
	warned time.Time
}

func newLimiter(max int, window time.Duration, keys int) *limiter {
	return &limiter{max: max, window: window, keys: keys, seen: map[string][]time.Time{}}
}

func (l *limiter) allow(key string, now time.Time) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	old := now.Add(-l.window)
	if _, ok := l.seen[key]; !ok && len(l.seen) >= l.keys {
		for k, t := range l.seen {
			if !t[len(t)-1].After(old) {
				delete(l.seen, k)
			}
		}
		if len(l.seen) >= l.keys {
			l.full = now
			return false
		}
	}
	t := l.seen[key]
	for len(t) > 0 && !t[0].After(old) {
		t = t[1:]
	}
	if len(t) >= l.max {
		l.seen[key] = t
		return false
	}
	l.seen[key] = append(t, now)
	return true
}

// overflow каже, що таблиця щойно заповнилась: це схоже на атаку з багатьох адрес. Не частіше ніж раз на every.
func (l *limiter) overflow(now time.Time, every time.Duration) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.full.IsZero() || now.Sub(l.warned) < every {
		return false
	}
	l.full, l.warned = time.Time{}, now
	return true
}

// clientKey повертає адресу відвідувача. Проксі дописує її праворуч у X-Forwarded-For, а все ліворуч
// може вигадати сам відвідувач, тому беремо hops-те значення справа. hops = 0: проксі немає.
func clientKey(r *http.Request, hops int) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		host = r.RemoteAddr
	}
	if hops > 0 {
		list := strings.Split(strings.Join(r.Header.Values("X-Forwarded-For"), ","), ",")
		if len(list) >= hops {
			host = strings.TrimSpace(list[len(list)-hops])
		}
	}
	ip, err := netip.ParseAddr(host)
	if err != nil {
		return "unknown"
	}
	ip = ip.Unmap().WithZone("")
	if ip.Is6() { // одному користувачу зазвичай дають цілу мережу /64
		if p, err := ip.Prefix(64); err == nil {
			return p.String()
		}
	}
	return ip.String()
}
