USE smart_mess;

CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE,
    phone VARCHAR(20) UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    is_super_admin TINYINT(1) NOT NULL DEFAULT 0,
    language ENUM('en', 'bn') NOT NULL DEFAULT 'en',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE = InnoDB;

CREATE TABLE tenants (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    type ENUM('mess', 'hostel') NOT NULL DEFAULT 'mess',
    join_code VARCHAR(20) NOT NULL UNIQUE,
    plan ENUM('basic', 'standard', 'hostel') NOT NULL DEFAULT 'basic',
    status ENUM('active', 'blocked') NOT NULL DEFAULT 'active',
    created_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (created_by) REFERENCES users (id)
) ENGINE = InnoDB;

CREATE TABLE memberships (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tenant_id INT NOT NULL,
    user_id INT NOT NULL,
    role ENUM(
        'manager',
        'member',
        'hostel_manager'
    ) NOT NULL DEFAULT 'member',
    status ENUM(
        'pending',
        'active',
        'removed'
    ) NOT NULL DEFAULT 'pending',
    joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_member (tenant_id, user_id),
    FOREIGN KEY (tenant_id) REFERENCES tenants (id),
    FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE = InnoDB;

CREATE TABLE meals (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tenant_id INT NOT NULL,
    user_id INT NOT NULL,
    meal_date DATE NOT NULL,
    breakfast TINYINT(1) NOT NULL DEFAULT 0,
    lunch TINYINT(1) NOT NULL DEFAULT 0,
    dinner TINYINT(1) NOT NULL DEFAULT 0,
    updated_by INT,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_meal (tenant_id, user_id, meal_date),
    FOREIGN KEY (tenant_id) REFERENCES tenants (id),
    FOREIGN KEY (user_id) REFERENCES users (id),
    FOREIGN KEY (updated_by) REFERENCES users (id)
) ENGINE = InnoDB;

CREATE TABLE bazar_entries (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tenant_id INT NOT NULL,
    bazar_date DATE NOT NULL,
    bought_by INT NOT NULL,
    total_amount DECIMAL(10, 2) NOT NULL DEFAULT 0,
    receipt_path VARCHAR(255),
    created_by INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (tenant_id) REFERENCES tenants (id),
    FOREIGN KEY (bought_by) REFERENCES users (id),
    FOREIGN KEY (created_by) REFERENCES users (id)
) ENGINE = InnoDB;

CREATE TABLE bazar_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    bazar_entry_id INT NOT NULL,
    item_name VARCHAR(100) NOT NULL,
    quantity DECIMAL(10, 2) NOT NULL,
    unit VARCHAR(20) NOT NULL,
    price DECIMAL(10, 2) NOT NULL,
    FOREIGN KEY (bazar_entry_id) REFERENCES bazar_entries (id) ON DELETE CASCADE
) ENGINE = InnoDB;

CREATE TABLE expenses (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tenant_id INT NOT NULL,
    expense_date DATE NOT NULL,
    category VARCHAR(50) NOT NULL,
    amount DECIMAL(10, 2) NOT NULL,
    note VARCHAR(255),
    receipt_path VARCHAR(255),
    created_by INT NOT NULL,
    FOREIGN KEY (tenant_id) REFERENCES tenants (id),
    FOREIGN KEY (created_by) REFERENCES users (id)
) ENGINE = InnoDB;

CREATE TABLE monthly_hisab (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tenant_id INT NOT NULL,
    month DATE NOT NULL,
    total_bazar DECIMAL(12, 2) NOT NULL DEFAULT 0,
    total_expense DECIMAL(12, 2) NOT NULL DEFAULT 0,
    total_meals INT NOT NULL DEFAULT 0,
    meal_rate DECIMAL(10, 2) NOT NULL DEFAULT 0,
    status ENUM('open', 'finalized') NOT NULL DEFAULT 'open',
    finalized_at TIMESTAMP NULL,
    UNIQUE KEY uq_hisab (tenant_id, month),
    FOREIGN KEY (tenant_id) REFERENCES tenants (id)
) ENGINE = InnoDB;

CREATE TABLE hisab_members (
    id INT AUTO_INCREMENT PRIMARY KEY,
    hisab_id INT NOT NULL,
    user_id INT NOT NULL,
    meals INT NOT NULL DEFAULT 0,
    cost DECIMAL(10, 2) NOT NULL DEFAULT 0,
    paid DECIMAL(10, 2) NOT NULL DEFAULT 0,
    balance DECIMAL(10, 2) NOT NULL DEFAULT 0,
    UNIQUE KEY uq_hm (hisab_id, user_id),
    FOREIGN KEY (hisab_id) REFERENCES monthly_hisab (id),
    FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE = InnoDB;

CREATE TABLE payments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tenant_id INT NOT NULL,
    hisab_id INT NULL,
    user_id INT NOT NULL,
    amount DECIMAL(10, 2) NOT NULL,
    method ENUM('cash', 'bkash', 'nagad') NOT NULL,
    status ENUM(
        'pending',
        'confirmed',
        'failed'
    ) NOT NULL DEFAULT 'pending',
    txn_ref VARCHAR(100),
    recorded_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (tenant_id) REFERENCES tenants (id),
    FOREIGN KEY (hisab_id) REFERENCES monthly_hisab (id),
    FOREIGN KEY (user_id) REFERENCES users (id),
    FOREIGN KEY (recorded_by) REFERENCES users (id)
) ENGINE = InnoDB;

CREATE TABLE settlements (
    id INT AUTO_INCREMENT PRIMARY KEY,
    hisab_id INT NOT NULL,
    from_user INT NOT NULL,
    to_user INT NOT NULL,
    amount DECIMAL(10, 2) NOT NULL,
    is_paid TINYINT(1) NOT NULL DEFAULT 0,
    FOREIGN KEY (hisab_id) REFERENCES monthly_hisab (id),
    FOREIGN KEY (from_user) REFERENCES users (id),
    FOREIGN KEY (to_user) REFERENCES users (id)
) ENGINE = InnoDB;

CREATE TABLE inventory_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tenant_id INT NOT NULL,
    name VARCHAR(80) NOT NULL,
    unit VARCHAR(20) NOT NULL,
    stock DECIMAL(10, 2) NOT NULL DEFAULT 0,
    alert_below DECIMAL(10, 2) NOT NULL DEFAULT 0,
    UNIQUE KEY uq_item (tenant_id, name),
    FOREIGN KEY (tenant_id) REFERENCES tenants (id)
) ENGINE = InnoDB;

CREATE TABLE stock_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    item_id INT NOT NULL,
    change_qty DECIMAL(10, 2) NOT NULL,
    reason VARCHAR(100),
    created_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (item_id) REFERENCES inventory_items (id),
    FOREIGN KEY (created_by) REFERENCES users (id)
) ENGINE = InnoDB;

CREATE TABLE disputes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tenant_id INT NOT NULL,
    user_id INT NOT NULL,
    dispute_date DATE NOT NULL,
    meal ENUM(
        'breakfast',
        'lunch',
        'dinner'
    ) NOT NULL,
    claimed INT NOT NULL,
    shown INT NOT NULL,
    message VARCHAR(500),
    status ENUM(
        'pending',
        'approved',
        'rejected'
    ) NOT NULL DEFAULT 'pending',
    manager_reply VARCHAR(500),
    resolved_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (tenant_id) REFERENCES tenants (id),
    FOREIGN KEY (user_id) REFERENCES users (id),
    FOREIGN KEY (resolved_by) REFERENCES users (id)
) ENGINE = InnoDB;

CREATE TABLE audit_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tenant_id INT,
    user_id INT,
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(50) NOT NULL,
    entity_id INT,
    details JSON,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (tenant_id) REFERENCES tenants (id),
    FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE = InnoDB;

CREATE TABLE rooms (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tenant_id INT NOT NULL,
    room_no VARCHAR(20) NOT NULL,
    capacity INT NOT NULL DEFAULT 4,
    UNIQUE KEY uq_room (tenant_id, room_no),
    FOREIGN KEY (tenant_id) REFERENCES tenants (id)
) ENGINE = InnoDB;

CREATE TABLE seats (
    id INT AUTO_INCREMENT PRIMARY KEY,
    room_id INT NOT NULL,
    seat_label VARCHAR(10) NOT NULL,
    user_id INT NULL,
    monthly_rent DECIMAL(10, 2) NOT NULL DEFAULT 0,
    UNIQUE KEY uq_seat (room_id, seat_label),
    FOREIGN KEY (room_id) REFERENCES rooms (id),
    FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE = InnoDB;

CREATE TABLE rent_payments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    seat_id INT NOT NULL,
    user_id INT NOT NULL,
    month DATE NOT NULL,
    amount DECIMAL(10, 2) NOT NULL,
    status ENUM('due', 'paid') NOT NULL DEFAULT 'due',
    paid_at TIMESTAMP NULL,
    UNIQUE KEY uq_rent (seat_id, month),
    FOREIGN KEY (seat_id) REFERENCES seats (id),
    FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE = InnoDB;

CREATE TABLE notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tenant_id INT,
    user_id INT NOT NULL,
    type VARCHAR(50) NOT NULL,
    message VARCHAR(255) NOT NULL,
    is_read TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (tenant_id) REFERENCES tenants (id),
    FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE = InnoDB;