CREATE TABLE rent_payment_submissions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    rent_payment_id INT NOT NULL,
    amount DECIMAL(10, 2) NOT NULL,
    method ENUM('cash', 'bkash', 'nagad') NOT NULL,
    txn_ref VARCHAR(100),
    receipt_id INT NULL,
    note VARCHAR(255),
    status ENUM('pending', 'confirmed', 'rejected') NOT NULL DEFAULT 'pending',
    submitted_by INT NOT NULL,
    reviewed_by INT NULL,
    review_note VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    reviewed_at TIMESTAMP NULL,
    KEY idx_rent_submission_payment_status (rent_payment_id, status),
    KEY idx_rent_submission_receipt (receipt_id),
    CONSTRAINT fk_rent_submission_payment
        FOREIGN KEY (rent_payment_id) REFERENCES rent_payments (id),
    CONSTRAINT fk_rent_submission_receipt
        FOREIGN KEY (receipt_id) REFERENCES receipt_files (id),
    CONSTRAINT fk_rent_submission_submitter
        FOREIGN KEY (submitted_by) REFERENCES users (id),
    CONSTRAINT fk_rent_submission_reviewer
        FOREIGN KEY (reviewed_by) REFERENCES users (id)
) ENGINE = InnoDB;
