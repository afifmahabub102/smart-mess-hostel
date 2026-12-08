ALTER TABLE payments
    ADD COLUMN hisab_id INT NULL AFTER tenant_id,
    ADD INDEX idx_payments_hisab (hisab_id),
    ADD CONSTRAINT fk_payments_hisab
        FOREIGN KEY (hisab_id) REFERENCES monthly_hisab (id);
