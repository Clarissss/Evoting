package handlers

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"math/rand"
	"net/http"
	"net/smtp"
	"os"
	"path/filepath"
	"strings"
	"time"

	crand "crypto/rand"
	"encoding/hex"
	"sync"

	"e-voting/internal/models"

	"github.com/gin-gonic/gin"
	"github.com/gocarina/gocsv"
	"github.com/jmoiron/sqlx"
)

// ----------------- ADMIN LOGIN -----------------
type Admin struct {
	ID        int            `db:"id" json:"id"`
	Username  string         `db:"username" json:"username"`
	Name      string         `db:"name" json:"name"`
	Email     string         `db:"email" json:"email"`
	OTP       sql.NullString `db:"otp" json:"-"`
	OTPExpiry sql.NullTime   `db:"otp_expired_at" json:"-"`
	CreatedAt time.Time      `db:"created_at" json:"created_at"`
	UpdatedAt time.Time      `db:"updated_at" json:"updated_at"`
}

// ----------------- SIMPLE ADMIN TOKEN STORE -----------------
var adminTokenStore = struct {
	sync.RWMutex
	tokens map[string]time.Time // token -> expiresAt
}{tokens: map[string]time.Time{}}

func generateAdminAPIToken() (string, error) {
	b := make([]byte, 32)
	if _, err := crand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

// ----------------- SIMPLE USER TOKEN STORE -----------------
type userTokenInfo struct {
	Username  string
	ExpiresAt time.Time
}

var userTokenStore = struct {
	sync.RWMutex
	tokens map[string]userTokenInfo // token -> info
}{tokens: map[string]userTokenInfo{}}

func generateUserAPIToken() (string, error) {
	b := make([]byte, 32)
	if _, err := crand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

// ----------------- SETUP ROUTES -----------------
func SetupRoutes(router *gin.Engine, db *sqlx.DB) {
	// CORS middleware
	router.Use(func(c *gin.Context) {
		c.Header("Access-Control-Allow-Origin", "*")
		c.Header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		c.Header("Access-Control-Allow-Headers", "Origin, Content-Type, Authorization")
		if c.Request.Method == "OPTIONS" {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}
		c.Next()
	})

	// Static files for uploads
	router.Static("/uploads", "./uploads")

	// Health check
	router.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"status":  "ok",
			"message": "Voting System API is running",
		})
	})

	api := router.Group("/api/v1")
	{
		auth := api.Group("/auth")
		{
			auth.POST("/login-mahasiswa", loginWithMahasiswa(db))

			// Admin OTP login
			auth.POST("/admin/request-otp", requestAdminOTP(db))
			auth.POST("/admin/verify-otp", verifyAdminOTP(db))

		}

		// Elections
		api.GET("/elections", listElections(db))
		api.GET("/elections/active", getActiveElection(db))
		// Public candidates list (active only)
		api.GET("/candidates", listActiveCandidates(db))
		// Public voting statistics
		api.GET("/statistics", getVotingStatistics(db))

		// Voting endpoint (user)
		api.POST("/vote", userAuthMiddleware(db), voteForCandidate(db))

		// Admin area for candidate management
		admin := api.Group("/admin")
		admin.Use(adminAuthMiddleware())
		{
			admin.GET("/candidates", adminListCandidates(db))
			admin.POST("/candidates", adminCreateCandidate(db))
			admin.PUT("/candidates/:id", adminUpdateCandidate(db))
			admin.DELETE("/candidates/:id", adminDeleteCandidate(db))
			admin.GET("/elections", adminListElections(db))
			admin.POST("/elections", adminCreateElection(db))
			admin.PUT("/elections/:id", adminUpdateElection(db))
			admin.POST("/upload", adminUploadImage())

			// Mahasiswa management
			admin.GET("/mahasiswa", adminListMahasiswa(db))
			admin.POST("/mahasiswa/import", adminImportMahasiswa(db))

			// Temporary account management
			admin.POST("/temp-accounts/generate", adminGenerateTempAccounts(db))
			admin.GET("/temp-accounts", adminListTempAccounts(db))
			admin.POST("/temp-accounts/revoke", adminRevokeTempAccount(db))
		}

	}
}

// ----------------- MIDDLEWARE -----------------
func adminAuthMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		raw := c.GetHeader("Authorization")
		if raw == "" {
			raw = c.Query("token")
		}
		token := raw
		if len(raw) > 7 && raw[:7] == "Bearer " {
			token = raw[7:]
		}
		if token == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "unauthorized admin"})
			return
		}
		adminTokenStore.RLock()
		exp, ok := adminTokenStore.tokens[token]
		adminTokenStore.RUnlock()
		if !ok || time.Now().After(exp) {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "unauthorized admin"})
			return
		}
		c.Next()
	}
}

func userAuthMiddleware(db *sqlx.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		raw := c.GetHeader("Authorization")
		if raw == "" {
			raw = c.Query("token")
		}
		token := raw
		if len(raw) > 7 && raw[:7] == "Bearer " {
			token = raw[7:]
		}
		if token == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "unauthorized user"})
			return
		}

		// Lookup token in store
		userTokenStore.RLock()
		info, ok := userTokenStore.tokens[token]
		userTokenStore.RUnlock()
		if !ok || time.Now().After(info.ExpiresAt) {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "invalid or expired user"})
			return
		}

		// Validate against DB in case revoked
		type tempRow struct {
			Username  string    `db:"username"`
			ExpiresAt time.Time `db:"expires_at"`
			Revoked   bool      `db:"revoked"`
		}
		var t tempRow
		err := db.Get(&t, "SELECT username, expires_at, revoked FROM temp_accounts WHERE username=?", info.Username)
		if err != nil || t.Revoked || time.Now().After(t.ExpiresAt) {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "invalid or expired user"})
			return
		}

		c.Set("temp_username", t.Username)
		c.Next()
	}
}

// ----------------- MODELS -----------------
type Candidate struct {
	ID         int       `db:"id" json:"id"`
	Name       string    `db:"name" json:"name"`
	PhotoURL   string    `db:"photo_url" json:"photo_url"`
	Vision     string    `db:"vision" json:"vision"`
	Mission    string    `db:"mission" json:"mission"`
	ElectionID *int      `db:"election_id" json:"election_id"`
	CreatedAt  time.Time `db:"created_at" json:"created_at"`
	UpdatedAt  time.Time `db:"updated_at" json:"updated_at"`
}

// CandidateDTO is the API representation using arrays for vision and mission
type CandidateDTO struct {
	ID         int       `json:"id"`
	Name       string    `json:"name"`
	PhotoURL   string    `json:"photo_url"`
	Vision     []string  `json:"vision"`
	Mission    []string  `json:"mission"`
	ElectionID *int      `json:"election_id"`
	CreatedAt  time.Time `json:"created_at"`
	UpdatedAt  time.Time `json:"updated_at"`
}

func toCandidateDTO(c Candidate) CandidateDTO {
	var v []string
	var m []string
	if c.Vision != "" {
		_ = json.Unmarshal([]byte(c.Vision), &v)
	}
	if c.Mission != "" {
		_ = json.Unmarshal([]byte(c.Mission), &m)
	}
	return CandidateDTO{
		ID:         c.ID,
		Name:       c.Name,
		PhotoURL:   c.PhotoURL,
		Vision:     v,
		Mission:    m,
		ElectionID: c.ElectionID,
		CreatedAt:  c.CreatedAt,
		UpdatedAt:  c.UpdatedAt,
	}
}

type Election struct {
	ID          int       `db:"id" json:"id"`
	Title       string    `db:"title" json:"title"`
	Description string    `db:"description" json:"description"`
	IsActive    bool      `db:"is_active" json:"is_active"`
	CreatedAt   time.Time `db:"created_at" json:"created_at"`
	UpdatedAt   time.Time `db:"updated_at" json:"updated_at"`
}

// ----------------- PUBLIC HANDLERS -----------------
func listActiveCandidates(db *sqlx.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		// First check if there's an active election
		var activeElection Election
		err := db.Get(&activeElection, "SELECT * FROM elections WHERE is_active=1 ORDER BY id DESC LIMIT 1")
		if err != nil {
			c.JSON(http.StatusOK, gin.H{"candidates": []CandidateDTO{}})
			return
		}

		var candidates []Candidate
		electionID := c.Query("election_id")
		query := "SELECT * FROM candidates WHERE (election_id=? OR election_id IS NULL)"
		args := []interface{}{activeElection.ID}

		if electionID != "" {
			query += " AND election_id=?"
			args = append(args, electionID)
		}
		query += " ORDER BY id DESC"

		if err := db.Select(&candidates, query, args...); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch candidates"})
			return
		}
		outs := make([]CandidateDTO, 0, len(candidates))
		for _, cc := range candidates {
			outs = append(outs, toCandidateDTO(cc))
		}
		c.JSON(http.StatusOK, gin.H{"candidates": outs})
	}
}

// ----------------- USER VOTING -----------------
func voteForCandidate(db *sqlx.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		var input struct {
			UserCampusID string `json:"user_campus_id"`
			CandidateID  int    `json:"candidate_id"`
			ElectionID   *int   `json:"election_id"`
		}
		if err := c.ShouldBindJSON(&input); err != nil || input.CandidateID == 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "candidate_id is required"})
			return
		}

		tempUser, ok := c.Get("temp_username")
		if !ok {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized user"})
			return
		}
		userID := fmt.Sprintf("%v", tempUser)

		var activeElection Election
		err := db.Get(&activeElection, "SELECT * FROM elections WHERE is_active=1 ORDER BY id DESC LIMIT 1")
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "no active election found"})
			return
		}

		var candidateExists int
		if err := db.Get(&candidateExists, "SELECT COUNT(1) FROM candidates WHERE id=? AND (election_id=? OR election_id IS NULL)", input.CandidateID, activeElection.ID); err != nil || candidateExists == 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "candidate not found or not part of active election"})
			return
		}

		_, err = db.Exec("INSERT INTO votes (user_campus_id, candidate_id, election_id) VALUES (?, ?, ?)", userID, input.CandidateID, activeElection.ID)
		if err != nil {
			c.JSON(http.StatusConflict, gin.H{"error": "Anda sudah memilih kandidat di pemilihan ini"})
			return
		}
		c.JSON(http.StatusOK, gin.H{"message": "Vote Berhasil"})
	}
}

// ----------------- ADMIN CANDIDATE HANDLERS -----------------
func adminListCandidates(db *sqlx.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		var candidates []Candidate
		electionID := c.Query("election_id")
		query := "SELECT * FROM candidates"
		args := []interface{}{}
		if electionID != "" {
			query += " WHERE election_id=?"
			args = append(args, electionID)
		}
		query += " ORDER BY id DESC"
		if err := db.Select(&candidates, query, args...); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch candidates"})
			return
		}
		outs := make([]CandidateDTO, 0, len(candidates))
		for _, cc := range candidates {
			outs = append(outs, toCandidateDTO(cc))
		}
		c.JSON(http.StatusOK, gin.H{"candidates": outs})
	}
}

func adminCreateCandidate(db *sqlx.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		var input struct {
			Name       string   `json:"name"`
			PhotoURL   string   `json:"photo_url"`
			Vision     []string `json:"vision"`
			Mission    []string `json:"mission"`
			ElectionID *int     `json:"election_id"`
		}
		if err := c.ShouldBindJSON(&input); err != nil || input.Name == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "name is required"})
			return
		}
		vj, _ := json.Marshal(input.Vision)
		mj, _ := json.Marshal(input.Mission)
		res, err := db.Exec("INSERT INTO candidates (name, photo_url, vision, mission, election_id) VALUES (?, ?, ?, ?, ?)", input.Name, input.PhotoURL, string(vj), string(mj), input.ElectionID)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create candidate"})
			return
		}
		id, _ := res.LastInsertId()
		c.JSON(http.StatusOK, gin.H{"message": "candidate created", "id": id})
	}
}

func adminUpdateCandidate(db *sqlx.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		id := c.Param("id")
		var input struct {
			Name       *string   `json:"name"`
			PhotoURL   *string   `json:"photo_url"`
			Vision     *[]string `json:"vision"`
			Mission    *[]string `json:"mission"`
			ElectionID *int      `json:"election_id"`
		}
		if err := c.ShouldBindJSON(&input); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid body"})
			return
		}
		// Build dynamic update
		query := "UPDATE candidates SET updated_at=NOW()"
		args := []interface{}{}
		if input.Name != nil {
			query += ", name=?"
			args = append(args, *input.Name)
		}
		if input.PhotoURL != nil {
			query += ", photo_url=?"
			args = append(args, *input.PhotoURL)
		}
		if input.Vision != nil {
			vj, _ := json.Marshal(*input.Vision)
			query += ", vision=?"
			args = append(args, string(vj))
		}
		if input.Mission != nil {
			mj, _ := json.Marshal(*input.Mission)
			query += ", mission=?"
			args = append(args, string(mj))
		}
		if input.ElectionID != nil {
			query += ", election_id=?"
			args = append(args, *input.ElectionID)
		}
		query += " WHERE id=?"
		args = append(args, id)

		if len(args) == 1 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "no fields to update"})
			return
		}

		if _, err := db.Exec(query, args...); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update candidate"})
			return
		}
		c.JSON(http.StatusOK, gin.H{"message": "candidate updated"})
	}
}

// ----------------- PUBLIC ELECTIONS -----------------
func listElections(db *sqlx.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		var elections []Election
		if err := db.Select(&elections, "SELECT * FROM elections ORDER BY id DESC"); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch elections"})
			return
		}
		c.JSON(http.StatusOK, gin.H{"elections": elections})
	}
}

func getActiveElection(db *sqlx.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		var e Election
		err := db.Get(&e, "SELECT * FROM elections WHERE is_active=1 ORDER BY id DESC LIMIT 1")
		if err != nil {
			c.JSON(http.StatusOK, gin.H{"election": nil})
			return
		}
		c.JSON(http.StatusOK, gin.H{"election": e})
	}
}

// ----------------- ADMIN ELECTIONS -----------------
func adminListElections(db *sqlx.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		var elections []Election
		if err := db.Select(&elections, "SELECT * FROM elections ORDER BY id DESC"); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch elections"})
			return
		}
		c.JSON(http.StatusOK, gin.H{"elections": elections})
	}
}

func adminCreateElection(db *sqlx.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		var input struct {
			Title       string `json:"title"`
			Description string `json:"description"`
			IsActive    *bool  `json:"is_active"`
		}
		if err := c.ShouldBindJSON(&input); err != nil || input.Title == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "title is required"})
			return
		}
		isActive := 0
		if input.IsActive != nil && *input.IsActive {
			isActive = 1
		}
		if isActive == 1 {
			_, _ = db.Exec("UPDATE elections SET is_active=0")
		}
		res, err := db.Exec("INSERT INTO elections (title, description, is_active) VALUES (?, ?, ?)", input.Title, input.Description, isActive)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create election"})
			return
		}
		id, _ := res.LastInsertId()
		c.JSON(http.StatusOK, gin.H{"message": "election created", "id": id})
	}
}

func adminUpdateElection(db *sqlx.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		id := c.Param("id")
		var input struct {
			Title       *string `json:"title"`
			Description *string `json:"description"`
			IsActive    *bool   `json:"is_active"`
		}
		if err := c.ShouldBindJSON(&input); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid body"})
			return
		}
		query := "UPDATE elections SET updated_at=NOW()"
		args := []interface{}{}
		updated := false
		if input.Title != nil {
			query += ", title=?"
			args = append(args, *input.Title)
			updated = true
		}
		if input.Description != nil {
			query += ", description=?"
			args = append(args, *input.Description)
			updated = true
		}
		if input.IsActive != nil {
			updated = true
			if *input.IsActive {
				query += ", is_active=1"
				_, _ = db.Exec("UPDATE elections SET is_active=0 WHERE id<>?", id)
			} else {
				query += ", is_active=0"
			}
		}
		query += " WHERE id=?"
		args = append(args, id)
		if !updated {
			c.JSON(http.StatusBadRequest, gin.H{"error": "no fields to update"})
			return
		}
		if _, err := db.Exec(query, args...); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update election"})
			return
		}
		c.JSON(http.StatusOK, gin.H{"message": "election updated"})
	}
}

func adminDeleteCandidate(db *sqlx.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		id := c.Param("id")
		if _, err := db.Exec("DELETE FROM candidates WHERE id=?", id); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete candidate"})
			return
		}
		c.JSON(http.StatusOK, gin.H{"message": "candidate deleted"})
	}
}

// ----------------- ADMIN UPLOAD HANDLER -----------------
func adminUploadImage() gin.HandlerFunc {
	return func(c *gin.Context) {
		file, err := c.FormFile("file")
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "file is required"})
			return
		}

		// Basic size limit (e.g., 5MB)
		if file.Size > 5*1024*1024 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "file too large; max 5MB"})
			return
		}

		// Validate extension whitelist
		name := filepath.Base(file.Filename)
		ext := filepath.Ext(strings.ToLower(name))
		allowedExt := map[string]bool{".jpg": true, ".jpeg": true, ".png": true, ".gif": true, ".webp": true}
		if !allowedExt[ext] {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid file type; allowed: jpg, jpeg, png, gif, webp"})
			return
		}

		src, err := file.Open()
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to open file"})
			return
		}
		defer src.Close()
		buf := make([]byte, 512)
		n, _ := src.Read(buf)
		contentType := http.DetectContentType(buf[:n])
		if !strings.HasPrefix(contentType, "image/") {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid content type; images only"})
			return
		}

		if _, err := src.Seek(0, 0); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to process file"})
			return
		}

		if err := os.MkdirAll("uploads", 0755); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to prepare storage"})
			return
		}

		filename := fmt.Sprintf("%d_%s", time.Now().UnixNano(), name)
		savePath := filepath.Join("uploads", filename)

		if err := c.SaveUploadedFile(file, savePath); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to save file"})
			return
		}

		// Return public URL
		url := fmt.Sprintf("/uploads/%s", filename)
		c.JSON(http.StatusOK, gin.H{"url": url})
	}
}

// ----------------- ADMIN HANDLERS -----------------
func requestAdminOTP(db *sqlx.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		var input struct {
			Username string `json:"username"`
		}
		if err := c.ShouldBindJSON(&input); err != nil || input.Username == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "username is required"})
			return
		}

		fmt.Println("Request OTP for username:", input.Username)

		var admin Admin
		err := db.Get(&admin, "SELECT * FROM admin WHERE username=?", input.Username)
		if err != nil {
			fmt.Println("Admin not found in DB:", err)
			c.JSON(http.StatusUnauthorized, gin.H{"error": "admin not found"})
			return
		}

		otp := generateOTP(6)
		expiry := time.Now().Add(5 * time.Minute)

		_, err = db.Exec("UPDATE admin SET otp=?, otp_expired_at=? WHERE id=?", otp, expiry, admin.ID)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to save OTP"})
			return
		}

		if err := sendEmail(admin.Email, "Your OTP Code", fmt.Sprintf("Hello %s,\n\nYour OTP code is: %s", admin.Name, otp)); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to send email"})
			return
		}

		c.JSON(http.StatusOK, gin.H{"message": "OTP sent to your email"})
	}
}

func verifyAdminOTP(db *sqlx.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		var input struct {
			Username string `json:"username"`
			OTP      string `json:"otp"`
		}
		if err := c.ShouldBindJSON(&input); err != nil || input.Username == "" || input.OTP == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "username and otp are required"})
			return
		}

		var admin Admin
		err := db.Get(&admin, "SELECT * FROM admin WHERE username=?", input.Username)
		if err != nil {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "admin not found"})
			return
		}

		if !admin.OTP.Valid || admin.OTP.String != input.OTP ||
			!admin.OTPExpiry.Valid || time.Now().After(admin.OTPExpiry.Time) {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid or expired OTP"})
			return
		}

		_, _ = db.Exec("UPDATE admin SET otp=NULL, otp_expired_at=NULL WHERE id=?", admin.ID)

		// issue random API token valid for 24 hours
		token, err := generateAdminAPIToken()
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to issue token"})
			return
		}
		adminTokenStore.Lock()
		adminTokenStore.tokens[token] = time.Now().Add(24 * time.Hour)
		adminTokenStore.Unlock()

		c.JSON(http.StatusOK, gin.H{
			"message": "Login success",
			"admin": gin.H{
				"id":       admin.ID,
				"username": admin.Username,
				"name":     admin.Name,
				"email":    admin.Email,
			},
			"token": token,
		})
	}
}

// ----------------- UTILS -----------------
func generateOTP(length int) string {
	rand.Seed(time.Now().UnixNano())
	otp := ""
	for i := 0; i < length; i++ {
		otp += fmt.Sprintf("%d", rand.Intn(10))
	}
	return otp
}

func sendEmail(to string, subject string, body string) error {
	from := "ptblboosting@gmail.com"
	password := "sjojweiomyffsgpj"

	msg := "From: " + from + "\n" +
		"To: " + to + "\n" +
		"Subject: " + subject + "\n\n" +
		body

	smtpHost := "smtp.gmail.com"
	smtpPort := "587"

	auth := smtp.PlainAuth("", from, password, smtpHost)
	return smtp.SendMail(smtpHost+":"+smtpPort, auth, from, []string{to}, []byte(msg))
}

// ----------------- MAHASISWA LOGIN HANDLER -----------------
func loginWithMahasiswa(db *sqlx.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		var input struct {
			Username string `json:"username"`
		}
		if err := c.ShouldBindJSON(&input); err != nil || input.Username == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "username is required"})
			return
		}

		type tempRow struct {
			Username       string         `db:"username"`
			MahasiswaEmail sql.NullString `db:"mahasiswa_email"`
			ExpiresAt      time.Time      `db:"expires_at"`
			Revoked        bool           `db:"revoked"`
		}
		var t tempRow
		err := db.Get(&t, "SELECT username, mahasiswa_email, expires_at, revoked FROM temp_accounts WHERE username=?", input.Username)
		if err != nil || t.Revoked || time.Now().After(t.ExpiresAt) {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid or expired username"})
			return
		}

		// If linked to mahasiswa, fetch it, else return minimal info
		var user models.Mahasiswa
		if t.MahasiswaEmail.Valid {
			_ = db.Get(&user, "SELECT * FROM mahasiswa WHERE email=?", t.MahasiswaEmail.String)
		}

		// Issue random user API token bound to temp username, valid until temp account expiry
		token, err := generateUserAPIToken()
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to issue token"})
			return
		}
		userTokenStore.Lock()
		userTokenStore.tokens[token] = userTokenInfo{Username: t.Username, ExpiresAt: t.ExpiresAt}
		userTokenStore.Unlock()

		c.JSON(http.StatusOK, models.MahasiswaLoginResponse{
			Message: "Login success",
			User:    user,
			Token:   token,
		})
	}
}

// ----------------- TEMP ACCOUNTS -----------------
func adminGenerateTempAccounts(db *sqlx.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		var input struct {
			Count    int    `json:"count"`
			TTLHours int    `json:"ttl_hours"`
			Prefix   string `json:"prefix"`
		}
		if err := c.ShouldBindJSON(&input); err != nil || input.Count <= 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "count is required and > 0"})
			return
		}
		if input.TTLHours <= 0 {
			input.TTLHours = 5
		}
		if input.Prefix == "" {
			input.Prefix = "user"
		}
		expires := time.Now().Add(time.Duration(input.TTLHours) * time.Hour)

		generated := make([]string, 0, input.Count)
		for i := 0; i < input.Count; i++ {
			// simple random suffix
			suffix := fmt.Sprintf("%06d", rand.Intn(1000000))
			username := fmt.Sprintf("%s%s", input.Prefix, suffix)
			_, err := db.Exec("INSERT INTO temp_accounts (username, expires_at) VALUES (?, ?)", username, expires)
			if err != nil {
				// try once more with a different suffix
				suffix = fmt.Sprintf("%06d", rand.Intn(1000000))
				username = fmt.Sprintf("%s%s", input.Prefix, suffix)
				_, err = db.Exec("INSERT INTO temp_accounts (username, expires_at) VALUES (?, ?)", username, expires)
				if err != nil {
					continue
				}
			}
			generated = append(generated, username)
		}
		c.JSON(http.StatusOK, gin.H{"generated": generated, "expires_at": expires})
	}
}

func adminListTempAccounts(db *sqlx.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		type tempRow struct {
			ID             int       `db:"id" json:"id"`
			Username       string    `db:"username" json:"username"`
			MahasiswaEmail *string   `db:"mahasiswa_email" json:"mahasiswa_email"`
			CreatedAt      time.Time `db:"created_at" json:"created_at"`
			ExpiresAt      time.Time `db:"expires_at" json:"expires_at"`
			Revoked        bool      `db:"revoked" json:"revoked"`
		}
		var rows []tempRow
		if err := db.Select(&rows, "SELECT id, username, mahasiswa_email, created_at, expires_at, revoked FROM temp_accounts ORDER BY id DESC"); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch temp accounts"})
			return
		}
		c.JSON(http.StatusOK, gin.H{"temp_accounts": rows})
	}
}

func adminRevokeTempAccount(db *sqlx.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		var input struct {
			Username string `json:"username"`
		}
		if err := c.ShouldBindJSON(&input); err != nil || input.Username == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "username is required"})
			return
		}
		if _, err := db.Exec("DELETE FROM temp_accounts WHERE username=?", input.Username); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete"})
			return
		}
		userTokenStore.Lock()
		for t, info := range userTokenStore.tokens {
			if info.Username == input.Username {
				delete(userTokenStore.tokens, t)
			}
		}
		userTokenStore.Unlock()
		c.JSON(http.StatusOK, gin.H{"message": "deleted"})
	}
}

// ----------------- ADMIN MAHASISWA HANDLERS -----------------
func adminListMahasiswa(db *sqlx.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		var mahasiswa []models.Mahasiswa
		if err := db.Select(&mahasiswa, "SELECT * FROM mahasiswa ORDER BY id DESC"); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch mahasiswa"})
			return
		}
		c.JSON(http.StatusOK, gin.H{"mahasiswa": mahasiswa})
	}
}

func adminImportMahasiswa(db *sqlx.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		file, err := c.FormFile("file")
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "file is required"})
			return
		}

		src, err := file.Open()
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to open file"})
			return
		}
		defer src.Close()

		// Parse CSV file
		var mahasiswaCSV []models.MahasiswaCSV
		if err := gocsv.Unmarshal(src, &mahasiswaCSV); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "failed to parse CSV file. Please ensure the file has columns: name, email, nrp"})
			return
		}

		// Validate and insert data
		var successCount, errorCount int
		var errors []string

		for _, csvData := range mahasiswaCSV {
			if csvData.Name == "" || csvData.Email == "" || csvData.NRP == "" {
				errorCount++
				errors = append(errors, fmt.Sprintf("Row with empty fields: name=%s, email=%s, nrp=%s", csvData.Name, csvData.Email, csvData.NRP))
				continue
			}

			// Check if email or NRP already exists
			var existingCount int
			err := db.Get(&existingCount, "SELECT COUNT(*) FROM mahasiswa WHERE email=? OR nrp=?", csvData.Email, csvData.NRP)
			if err != nil {
				errorCount++
				errors = append(errors, fmt.Sprintf("Database error for %s: %v", csvData.Email, err))
				continue
			}

			if existingCount > 0 {
				errorCount++
				errors = append(errors, fmt.Sprintf("Email %s or NRP %s already exists", csvData.Email, csvData.NRP))
				continue
			}

			// Insert new mahasiswa
			_, err = db.Exec("INSERT INTO mahasiswa (name, email, nrp) VALUES (?, ?, ?)", csvData.Name, csvData.Email, csvData.NRP)
			if err != nil {
				errorCount++
				errors = append(errors, fmt.Sprintf("Failed to insert %s: %v", csvData.Email, err))
				continue
			}

			successCount++
		}

		c.JSON(http.StatusOK, gin.H{
			"message":       "Import completed",
			"success_count": successCount,
			"error_count":   errorCount,
			"errors":        errors,
		})
	}
}

// ----------------- PUBLIC STATISTICS HANDLER -----------------
func getVotingStatistics(db *sqlx.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		// First check if there's an active election
		var activeElection Election
		err := db.Get(&activeElection, "SELECT * FROM elections WHERE is_active=1 ORDER BY id DESC LIMIT 1")
		if err != nil {
			c.JSON(http.StatusOK, gin.H{
				"active_election": nil,
				"message":         "Tidak ada voting yang berlangsung",
				"statistics":      []VotingStat{},
			})
			return
		}

		// Get voting statistics for active election
		var stats []VotingStat
		query := `
			SELECT 
				c.id as candidate_id,
				c.name as candidate_name,
				c.photo_url,
				COUNT(v.id) as vote_count
			FROM candidates c
			LEFT JOIN votes v ON c.id = v.candidate_id AND v.election_id = ?
			WHERE c.election_id = ? OR c.election_id IS NULL
			GROUP BY c.id, c.name, c.photo_url
			ORDER BY vote_count DESC, c.name ASC
		`

		if err := db.Select(&stats, query, activeElection.ID, activeElection.ID); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch voting statistics"})
			return
		}

		// Calculate total votes
		totalVotes := 0
		for _, stat := range stats {
			totalVotes += stat.VoteCount
		}

		// Add percentage to each stat
		for i := range stats {
			if totalVotes > 0 {
				stats[i].Percentage = float64(stats[i].VoteCount) / float64(totalVotes) * 100
			} else {
				stats[i].Percentage = 0
			}
		}

		c.JSON(http.StatusOK, gin.H{
			"active_election": activeElection,
			"total_votes":     totalVotes,
			"statistics":      stats,
		})
	}
}

// VotingStat represents voting statistics for a candidate
type VotingStat struct {
	CandidateID   int     `db:"candidate_id" json:"candidate_id"`
	CandidateName string  `db:"candidate_name" json:"candidate_name"`
	PhotoURL      string  `db:"photo_url" json:"photo_url"`
	VoteCount     int     `db:"vote_count" json:"vote_count"`
	Percentage    float64 `json:"percentage"`
}
