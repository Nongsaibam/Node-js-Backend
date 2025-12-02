CREATE DATABASE IF NOT EXISTS otp_demo;
USE otp_demo;

-- Remove old otps table
DROP TABLE IF EXISTS otps;

-- Create correct otps table
CREATE TABLE otps (
  id INT AUTO_INCREMENT PRIMARY KEY,
  phone VARCHAR(30),
  otp VARCHAR(10),
  expires_at DATETIME,
  verified TINYINT(1) DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create users table
DROP TABLE IF EXISTS users;

CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(255),
  phone VARCHAR(30) UNIQUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
