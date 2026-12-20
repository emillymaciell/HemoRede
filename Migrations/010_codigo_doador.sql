ALTER TABLE pessoas ADD COLUMN codigo VARCHAR(7) CHARACTER SET ascii COLLATE ascii_bin NULL, ADD UNIQUE KEY uk_pessoas_codigo (codigo);
