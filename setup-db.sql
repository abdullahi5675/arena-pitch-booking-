-- Create tables
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    phone VARCHAR(20),
    role VARCHAR(20) DEFAULT 'captain' CHECK (role IN ('captain', 'manager', 'owner', 'admin')),
    is_admin BOOLEAN DEFAULT FALSE,
    reset_code VARCHAR(10),
    reset_code_expires TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS teams (
    id SERIAL PRIMARY KEY,
    team_name VARCHAR(100) UNIQUE NOT NULL,
    captain_id INT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS pricing_categories (
    id SERIAL PRIMARY KEY,
    category VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL,
    hourly_rate NUMERIC(10, 2) NOT NULL DEFAULT 15000.00,
    description TEXT,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_by INT REFERENCES users(id) ON DELETE SET NULL
);

-- Seed initial pricing categories if empty
INSERT INTO pricing_categories (category, name, hourly_rate, description) VALUES
('football_match', 'Standard 7-a-side Football Match', 15000.00, '2 Teams (Home vs Away squad), referee whistle, floodlights & pitch lines'),
('training', 'Squad Training & Drills', 12000.00, 'Single team tactical training, cones, bibs and agility drills'),
('event', 'Community & Corporate Tournament/Event', 25000.00, 'Tournaments, corporate leagues, brand sports day & ceremonies'),
('wedding', 'Wedding Reception & Celebrations', 35000.00, 'Large gatherings, open-air turf setups & festivities'),
('other', 'Other Custom Pitch Activities', 20000.00, 'Photography, filming, fitness bootcamps & special sessions')
ON CONFLICT (category) DO UPDATE SET 
    name = EXCLUDED.name, 
    description = EXCLUDED.description;

CREATE TABLE IF NOT EXISTS bookings (
    id SERIAL PRIMARY KEY,
    user_id INT REFERENCES users(id) ON DELETE CASCADE NOT NULL,
    booking_date DATE NOT NULL,
    start_time VARCHAR(8) NOT NULL,
    end_time VARCHAR(8) NOT NULL,
    duration_hours INT NOT NULL CHECK (duration_hours IN (1, 2, 3, 4, 5, 6, 8)),
    purpose VARCHAR(50) NOT NULL,
    home_team_id INT REFERENCES teams(id) ON DELETE SET NULL,
    opponent_team_name VARCHAR(100),
    opponent_team_id INT REFERENCES teams(id) ON DELETE SET NULL,
    event_description TEXT,
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'cancelled', 'completed')),
    amount NUMERIC(10, 2) DEFAULT 0.00,
    hourly_rate_at_booking NUMERIC(10, 2) DEFAULT 15000.00,
    payment_status VARCHAR(20) DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'paid', 'refunded')),
    payment_reference VARCHAR(100),
    paid_at TIMESTAMP,
    pass_code VARCHAR(30) UNIQUE,
    is_checked_in BOOLEAN DEFAULT FALSE,
    is_expired BOOLEAN DEFAULT FALSE,
    check_in_time TIMESTAMP,
    check_out_time TIMESTAMP,
    rejection_reason TEXT,
    approved_by INT REFERENCES users(id) ON DELETE SET NULL,
    approved_at TIMESTAMP,
    rejected_at TIMESTAMP,
    admin_notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for faster queries
CREATE INDEX IF NOT EXISTS idx_bookings_date ON bookings(booking_date);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings(status);
CREATE INDEX IF NOT EXISTS idx_bookings_payment_status ON bookings(payment_status);
CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings(user_id);
CREATE INDEX IF NOT EXISTS idx_bookings_pass_code ON bookings(pass_code);
