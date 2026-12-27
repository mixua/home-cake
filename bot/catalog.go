package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"os"
)

// Piece — поштучний десерт, Cake — позиція з форми. Опис полів у catalog.js.
type Piece struct {
	ID    string   `json:"id"`
	Name  string   `json:"name"`
	Size  string   `json:"size"`
	Price int      `json:"price"`
	Kinds []string `json:"kinds"`
}

type Size struct {
	Name  string `json:"name"`
	Size  string `json:"size"`
	Price string `json:"price"`
}

type Cake struct {
	ID        string   `json:"id"`
	Name      string   `json:"name"`
	Price     string   `json:"price"`
	Kg        int      `json:"kg"`
	Min       float64  `json:"min"`
	Max       float64  `json:"max"`
	Step      float64  `json:"step"`
	Sizes     []Size   `json:"sizes"`
	Fills     []string `json:"fills"`
	Pieces    []string `json:"pieces"`
	MinPieces int      `json:"minPieces"`
	Set       bool     `json:"set"`
}

type Catalog struct {
	MinDays int     `json:"minDays"`
	Open    int     `json:"open"`
	Close   int     `json:"close"`
	Advise  string  `json:"advise"`
	Pieces  []Piece `json:"pieces"`
	Cakes   []Cake  `json:"cakes"`
}

// loadCatalog читає catalog.js сайту: JSON від першої до останньої фігурної дужки.
func loadCatalog(path string) (*Catalog, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	from, to := bytes.IndexByte(raw, '{'), bytes.LastIndexByte(raw, '}')
	if from < 0 || to < from {
		return nil, errors.New("у каталозі немає JSON")
	}
	dec := json.NewDecoder(bytes.NewReader(raw[from : to+1]))
	dec.DisallowUnknownFields()
	var c Catalog
	if err := dec.Decode(&c); err != nil {
		return nil, fmt.Errorf("каталог: %w", err)
	}
	if len(c.Cakes) == 0 || len(c.Pieces) == 0 || c.MinDays < 0 || c.Open >= c.Close || c.Advise == "" {
		return nil, errors.New("каталог неповний")
	}
	for _, p := range c.Pieces {
		if p.ID == "" || p.Name == "" || p.Price <= 0 {
			return nil, fmt.Errorf("каталог: десерт %q без назви або ціни", p.ID)
		}
	}
	for _, k := range c.Cakes {
		if k.ID == "" || k.Name == "" || (k.Kg <= 0 && k.Price == "") {
			return nil, fmt.Errorf("каталог: позиція %q без назви або ціни", k.ID)
		}
		for _, id := range k.Pieces {
			if c.piece(id) == nil {
				return nil, fmt.Errorf("каталог: у %q невідомий десерт %q", k.ID, id)
			}
		}
	}
	return &c, nil
}

func (c *Catalog) piece(id string) *Piece {
	for i := range c.Pieces {
		if c.Pieces[i].ID == id {
			return &c.Pieces[i]
		}
	}
	return nil
}

func (c *Catalog) cake(id string) *Cake {
	for i := range c.Cakes {
		if c.Cakes[i].ID == id {
			return &c.Cakes[i]
		}
	}
	return nil
}
