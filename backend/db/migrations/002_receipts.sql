CREATE TABLE receipt_files (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tenant_id INT NOT NULL,
    mime_type VARCHAR(50) NOT NULL,
    original_name VARCHAR(255),
    size_bytes INT NOT NULL,
    data MEDIUMBLOB NOT NULL,
    uploaded_by INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (tenant_id) REFERENCES tenants (id),
    FOREIGN KEY (uploaded_by) REFERENCES users (id)
) ENGINE = InnoDB;

ALTER TABLE bazar_entries ADD COLUMN receipt_id INT NULL;

ALTER TABLE expenses ADD COLUMN receipt_id INT NULL;