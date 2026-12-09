CREATE TABLE gateway_checkouts (
    id CHAR(36) NOT NULL PRIMARY KEY,
    tenant_id INT NOT NULL,
    user_id INT NOT NULL,
    provider ENUM('bkash', 'nagad') NOT NULL,
    flow ENUM('monthly_hisab', 'hostel_rent') NOT NULL,
    amount DECIMAL(10, 2) NOT NULL,
    status ENUM('initiated', 'verified', 'failed') NOT NULL DEFAULT 'initiated',
    payment_id INT NULL,
    rent_submission_id INT NULL,
    provider_payment_id VARCHAR(100) NULL,
    provider_transaction_id VARCHAR(100) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_gateway_monthly_payment (payment_id),
    UNIQUE KEY uq_gateway_rent_submission (rent_submission_id),
    UNIQUE KEY uq_gateway_provider_payment (provider, provider_payment_id),
    UNIQUE KEY uq_gateway_provider_transaction (provider, provider_transaction_id),
    KEY idx_gateway_tenant_user (tenant_id, user_id, created_at),
    CONSTRAINT fk_gateway_tenant
        FOREIGN KEY (tenant_id) REFERENCES tenants (id),
    CONSTRAINT fk_gateway_user
        FOREIGN KEY (user_id) REFERENCES users (id),
    CONSTRAINT fk_gateway_payment
        FOREIGN KEY (payment_id) REFERENCES payments (id),
    CONSTRAINT fk_gateway_rent_submission
        FOREIGN KEY (rent_submission_id) REFERENCES rent_payment_submissions (id)
) ENGINE = InnoDB;
