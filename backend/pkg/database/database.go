package database

import (
	"e-voting/internal/config"
	"fmt"

	_ "github.com/go-sql-driver/mysql"
	"github.com/jmoiron/sqlx"
)

func Init(cfg config.DatabaseConfig) (*sqlx.DB, error) {
	dsn := fmt.Sprintf("%s:%s@tcp(%s:%s)/%s?charset=utf8mb4&parseTime=True&loc=Local",
		cfg.Username, cfg.Password, cfg.Host, cfg.Port, cfg.DBName)

	db, err := sqlx.Connect("mysql", dsn)
	if err != nil {
		return nil, fmt.Errorf("failed to connect to database: %w", err)
	}

	// Test connection
	if err := db.Ping(); err != nil {
		return nil, fmt.Errorf("failed to ping database: %w", err)
	}

	return db, nil
}

// EnsureSchema creates required tables if they do not exist.
func EnsureSchema(db *sqlx.DB) error {
	// Elections table
	_, err := db.Exec(`
        CREATE TABLE IF NOT EXISTS elections (
            id INT AUTO_INCREMENT PRIMARY KEY,
            title VARCHAR(255) NOT NULL,
            description TEXT NULL,
            is_active TINYINT(1) NOT NULL DEFAULT 0,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `)
	if err != nil {
		return fmt.Errorf("failed to create elections table: %w", err)
	}

	// Candidates table
	_, err = db.Exec(`
        CREATE TABLE IF NOT EXISTS candidates (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(255) NOT NULL,
            photo_url VARCHAR(1024) NULL,
            vision TEXT NULL,
            mission TEXT NULL,
            election_id INT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `)
	if err != nil {
		return fmt.Errorf("failed to create candidates table: %w", err)
	}

	// Ensure election_id column exists on candidates (for existing DBs)
	_, _ = db.Exec(`ALTER TABLE candidates ADD COLUMN election_id INT NULL`)
	// Add FK if possible (ignore if already exists)
	_, _ = db.Exec(`ALTER TABLE candidates ADD CONSTRAINT fk_candidates_election FOREIGN KEY (election_id) REFERENCES elections(id) ON DELETE SET NULL`)

	// Remove is_active column from candidates (for existing DBs)
	_, _ = db.Exec(`ALTER TABLE candidates DROP COLUMN is_active`)

	// Votes table - one vote per user (campus_id) per election
	_, err = db.Exec(`
        CREATE TABLE IF NOT EXISTS votes (
            id INT AUTO_INCREMENT PRIMARY KEY,
            user_campus_id VARCHAR(255) NOT NULL,
            candidate_id INT NOT NULL,
            election_id INT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uniq_user_vote (user_campus_id, election_id),
            CONSTRAINT fk_votes_candidate FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE,
            CONSTRAINT fk_votes_election FOREIGN KEY (election_id) REFERENCES elections(id) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `)
	if err != nil {
		return fmt.Errorf("failed to create votes table: %w", err)
	}

	// Ensure votes has election_id and proper unique index (for existing DBs)
	_, _ = db.Exec(`ALTER TABLE votes ADD COLUMN election_id INT NULL`)
	_, _ = db.Exec(`ALTER TABLE votes DROP INDEX uniq_user_vote`)
	_, _ = db.Exec(`ALTER TABLE votes ADD UNIQUE KEY uniq_user_vote (user_campus_id, election_id)`)
	_, _ = db.Exec(`ALTER TABLE votes ADD CONSTRAINT fk_votes_election FOREIGN KEY (election_id) REFERENCES elections(id) ON DELETE SET NULL`)

	// Mahasiswa table for student authentication
	_, err = db.Exec(`
        CREATE TABLE IF NOT EXISTS mahasiswa (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(255) NOT NULL,
            email VARCHAR(255) NOT NULL UNIQUE,
            nrp VARCHAR(50) NOT NULL UNIQUE,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `)
	if err != nil {
		return fmt.Errorf("failed to create mahasiswa table: %w", err)
	}

	// Temporary accounts for student login without password
	_, err = db.Exec(`
        CREATE TABLE IF NOT EXISTS temp_accounts (
            id INT AUTO_INCREMENT PRIMARY KEY,
            username VARCHAR(64) NOT NULL UNIQUE,
            mahasiswa_email VARCHAR(255) NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            expires_at TIMESTAMP NOT NULL,
            revoked TINYINT(1) NOT NULL DEFAULT 0
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `)
	if err != nil {
		return fmt.Errorf("failed to create temp_accounts table: %w", err)
	}

	return nil
}
