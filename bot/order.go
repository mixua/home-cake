package main

import (
	"fmt"
	"math"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf16"
)

// Order — те, що надсилає форма. Назв і цін тут немає: їх бере сервер зі свого каталогу.
type Order struct {
	ID     string       `json:"id"`
	Cake   string       `json:"cake"`
	Size   string       `json:"size"`
	Fill   string       `json:"fill"`
	Kg     float64      `json:"kg"`
	Pieces []OrderPiece `json:"pieces"`
	Sample int          `json:"sample"`
	Date   string       `json:"date"`
	Time   string       `json:"time"`
	Note   string       `json:"note"`
	Name   string       `json:"name"`
	Phone  string       `json:"phone"`
	Token  string       `json:"token"`
}

type OrderPiece struct {
	ID    string   `json:"id"`
	Qty   int      `json:"qty"`
	Kinds []string `json:"kinds"`
}

const (
	maxName  = 100
	maxNote  = 1000
	maxKg    = 100
	maxQty   = 1000
	maxDays  = 730
	maxUnits = 4000 // межа Telegram 4096 одиниць UTF-16
)

var (
	idRe    = regexp.MustCompile(`^(?:0[1-9]|[12]\d|3[01])(?:0[1-9]|1[0-2])-[2-9A-HJ-NP-Z]{3}$`)
	phoneRe = regexp.MustCompile(`^(?:\+?38)?(0\d{9})$`)
	phoneCh = regexp.MustCompile(`^[\d\s()+-]+$`)
	spaceRe = regexp.MustCompile(`[\s()-]`)

	weekdays = [...]string{"неділя", "понеділок", "вівторок", "середа", "четвер", "п’ятниця", "субота"}
	months   = [...]string{"січня", "лютого", "березня", "квітня", "травня", "червня", "липня", "серпня", "вересня", "жовтня", "листопада", "грудня"}
)

// fieldError називає лише поле, без введеного значення: його можна писати в журнал.
type fieldError string

func (e fieldError) Error() string { return string(e) }

// message перевіряє замовлення за каталогом і складає текст для групи.
// Друге значення: де в тексті стоїть введене людиною.
func (c *Catalog) message(o *Order, now time.Time, site string) (string, []entity, error) {
	fail := func(err error) (string, []entity, error) { return "", nil, err }
	if !idRe.MatchString(o.ID) {
		return fail(fieldError("id"))
	}
	k := c.cake(o.Cake)
	if k == nil {
		return fail(fieldError("cake"))
	}
	var b strings.Builder
	fmt.Fprintf(&b, "Нове замовлення № %s\n\n%s\n", o.ID, k.Name)
	price := k.Price

	if len(k.Sizes) > 0 {
		i := slices.IndexFunc(k.Sizes, func(s Size) bool { return s.Name == o.Size })
		if i < 0 {
			return fail(fieldError("size"))
		}
		fmt.Fprintf(&b, "Розмір: %s, %s\n", k.Sizes[i].Name, k.Sizes[i].Size)
		price = k.Sizes[i].Price
	} else if o.Size != "" {
		return fail(fieldError("size"))
	}

	if len(k.Fills) > 0 {
		switch {
		case o.Fill == c.Advise:
			b.WriteString("Начинка: просить порадити\n")
		case slices.Contains(k.Fills, o.Fill):
			fmt.Fprintf(&b, "Начинка: %s\n", o.Fill)
		default:
			return fail(fieldError("fill"))
		}
	} else if o.Fill != "" {
		return fail(fieldError("fill"))
	}

	if k.Kg > 0 {
		top := k.Max
		if top == 0 {
			top = maxKg
		}
		if o.Kg < k.Min || o.Kg > top {
			return fail(fieldError("kg"))
		}
		kg := math.Round(o.Kg*100) / 100
		fmt.Fprintf(&b, "Вага: %s кг\n", strings.Replace(strconv.FormatFloat(kg, 'f', -1, 64), ".", ",", 1))
		price = uah(int(math.Round(float64(k.Kg) * o.Kg)))
	} else if o.Kg != 0 {
		return fail(fieldError("kg"))
	}

	if len(k.Pieces) > 0 {
		sum, err := c.pieces(&b, k, o.Pieces)
		if err != nil {
			return fail(err)
		}
		price = uah(sum)
	} else if len(o.Pieces) > 0 {
		return fail(fieldError("pieces"))
	}
	fmt.Fprintf(&b, "Ціна: %s\n", price)

	if o.Sample < 0 || o.Sample > 99999 {
		return fail(fieldError("sample"))
	}
	if o.Sample > 0 {
		fmt.Fprintf(&b, "Зразок: %s/img/roboty/r%d.webp\n", site, o.Sample)
	}

	when, err := c.pickup(o, now)
	if err != nil {
		return fail(err)
	}
	name := oneLine(o.Name, maxName)
	if name == "" {
		return fail(fieldError("name"))
	}
	phone := ""
	if phoneCh.MatchString(o.Phone) {
		if m := phoneRe.FindStringSubmatch(spaceRe.ReplaceAllString(o.Phone, "")); m != nil {
			phone = "+38" + m[1]
		}
	}
	if phone == "" {
		return fail(fieldError("phone"))
	}
	var typed []entity
	// Telegram сам робить посилання з адрес у звичайному тексті, а всередині code не робить.
	quote := func(s string) {
		typed = append(typed, entity{"code", units(b.String()), units(s)})
		b.WriteString(s)
	}
	fmt.Fprintf(&b, "\nВидача: %s\nІм’я: ", when)
	quote(name)
	fmt.Fprintf(&b, "\nТелефон: %s", phone)
	// Введене людиною стоїть останнім і одним рядком, щоб не вдавати з себе інші поля.
	if note := oneLine(o.Note, maxNote); note != "" {
		b.WriteString("\n\nПобажання: ")
		quote(note)
	}
	if units(b.String()) > maxUnits { // межі полів і каталог цього не дозволяють
		return fail(fieldError("length"))
	}
	return b.String(), typed, nil
}

func (c *Catalog) pieces(b *strings.Builder, k *Cake, list []OrderPiece) (int, error) {
	if len(list) == 0 || len(list) > len(k.Pieces) {
		return 0, fieldError("pieces")
	}
	sum, seen := 0, map[string]bool{}
	for _, it := range list {
		p := c.piece(it.ID)
		if p == nil || seen[it.ID] || !slices.Contains(k.Pieces, it.ID) || it.Qty < max(1, k.MinPieces) || it.Qty > maxQty {
			return 0, fieldError("pieces")
		}
		seen[it.ID] = true
		if (len(p.Kinds) > 0) != (len(it.Kinds) > 0) || len(it.Kinds) > len(p.Kinds) {
			return 0, fieldError("kinds")
		}
		for i, kind := range it.Kinds {
			if !slices.Contains(p.Kinds, kind) || slices.Contains(it.Kinds[:i], kind) {
				return 0, fieldError("kinds")
			}
		}
		fmt.Fprintf(b, "• %s: %d шт.", p.Name, it.Qty)
		if len(it.Kinds) > 0 {
			fmt.Fprintf(b, " (%s)", strings.Join(it.Kinds, ", "))
		}
		b.WriteByte('\n')
		sum += p.Price * it.Qty
	}
	return sum, nil
}

func (c *Catalog) pickup(o *Order, now time.Time) (string, error) {
	day, err := time.Parse(time.DateOnly, o.Date)
	if err != nil {
		return "", fieldError("date")
	}
	y, m, d := now.Date()
	left := int(day.Sub(time.Date(y, m, d, 0, 0, 0, 0, time.UTC)).Hours() / 24)
	// Один день запасу: форму могли відкрити до опівночі або в іншому часовому поясі.
	if left < c.MinDays-1 || left > maxDays {
		return "", fieldError("date")
	}
	at, err := time.Parse("15:04", o.Time)
	mins := at.Hour()*60 + at.Minute()
	if err != nil || mins%30 != 0 || mins < c.Open*60 || mins > c.Close*60 {
		return "", fieldError("time")
	}
	text := fmt.Sprintf("%s, %d %s", weekdays[day.Weekday()], day.Day(), months[day.Month()-1])
	if day.Year() != y {
		text += fmt.Sprintf(" %d", day.Year())
	}
	return fmt.Sprintf("%s, %d:%02d", text, at.Hour(), at.Minute()), nil
}

// oneLine прибирає переноси, керівні й невидимі знаки (зокрема ті, що перевертають текст) і обмежує довжину.
func oneLine(s string, limit int) string {
	s = strings.Map(func(r rune) rune {
		switch {
		case unicode.IsSpace(r):
			return ' '
		case unicode.In(r, unicode.Cc, unicode.Cf, unicode.Co, unicode.Cs) || r == unicode.ReplacementChar:
			return -1
		}
		return r
	}, s)
	s = strings.Join(strings.Fields(s), " ")
	if r := []rune(s); len(r) > limit {
		return string(r[:limit]) + "… (скорочено, повністю в листі)"
	}
	return s
}

// entity — позначка частини тексту в Telegram.
type entity struct {
	Type   string `json:"type"`
	Offset int    `json:"offset"`
	Length int    `json:"length"`
}

// units рахує довжину так, як Telegram: в одиницях UTF-16.
func units(s string) int { return len(utf16.Encode([]rune(s))) }

func uah(n int) string {
	s := strconv.Itoa(n)
	for i := len(s) - 3; i > 0; i -= 3 {
		s = s[:i] + " " + s[i:]
	}
	return s + " грн"
}
