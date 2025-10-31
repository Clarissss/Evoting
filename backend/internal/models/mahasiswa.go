package models

import (
	"time"
)

// Mahasiswa represents a student in the database
type Mahasiswa struct {
	ID        int       `db:"id" json:"id"`
	Name      string    `db:"name" json:"name"`
	Email     string    `db:"email" json:"email"`
	NRP       string    `db:"nrp" json:"nrp"`
	CreatedAt time.Time `db:"created_at" json:"created_at"`
	UpdatedAt time.Time `db:"updated_at" json:"updated_at"`
}

// MahasiswaLoginRequest represents the login request structure
type MahasiswaLoginRequest struct {
	Email    string `json:"email" binding:"required"`
	Password string `json:"password" binding:"required"`
}

// MahasiswaLoginResponse represents the login response structure
type MahasiswaLoginResponse struct {
	Message string    `json:"message"`
	User    Mahasiswa `json:"user"`
	Token   string    `json:"token"`
}

// MahasiswaCSV represents the CSV structure for importing mahasiswa data
type MahasiswaCSV struct {
	Name  string `csv:"name"`
	Email string `csv:"email"`
	NRP   string `csv:"nrp"`
}
