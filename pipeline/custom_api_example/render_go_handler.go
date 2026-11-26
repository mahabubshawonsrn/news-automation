// Go Handler for Render / Self-Hosted Web Server with Neon DB (PostgreSQL)
// package main

package main

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/lib/pq"
	_ "github.com/lib/pq"
)

type NewsPayload struct {
	Title         string   `json:"title"`
	Content       string   `json:"content"`
	Summary       string   `json:"summary"`
	Category      string   `json:"category"`
	Tags          []string `json:"tags"`
	FeaturedImage string   `json:"featured_image"`
	SourceURL     string   `json:"source_url"`
	PublishedAt   string   `json:"published_at"`
}

func PublishNewsHandler(db *sql.DB) http.HandlerFunc {
	expectedSecret := os.Getenv("PIPELINE_SECRET")

	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		// Auth check
		if expectedSecret != "" {
			authHeader := r.Header.Get("Authorization")
			if authHeader != "Bearer "+expectedSecret {
				http.Error(w, `{"error": "Unauthorized"}`, http.StatusUnauthorized)
				return
			}
		}

		var payload NewsPayload
		if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
			http.Error(w, `{"error": "Invalid JSON body"}`, http.StatusBadRequest)
			return
		}

		slug := strings.ReplaceAll(strings.ToLower(payload.Title), " ", "-")
		if len(slug) > 80 {
			slug = slug[:80]
		}
		slug = fmt.Sprintf("%s-%d", slug, time.Now().Unix()%10000)

		query := `
			INSERT INTO news_articles (
				title, slug, summary, content_html, category, tags, featured_image_url, source_url, published_at
			) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
			RETURNING id, slug;
		`

		var id int64
		var returnSlug string
		err := db.QueryRow(
			query,
			payload.Title,
			slug,
			payload.Summary,
			payload.Content,
			payload.Category,
			pq.Array(payload.Tags),
			payload.FeaturedImage,
			payload.SourceURL,
		).Scan(&id, &returnSlug)

		if err != nil {
			log.Printf("Neon DB insert error: %v", err)
			http.Error(w, fmt.Sprintf(`{"error": "%v"}`, err), http.StatusInternalServerError)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusCreated)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": true,
			"id":      id,
			"slug":    returnSlug,
			"message": "Successfully published to Go + Neon DB!",
		})
	}
}
