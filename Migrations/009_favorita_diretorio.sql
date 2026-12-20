ALTER TABLE pessoas ADD COLUMN favorita_local INT NULL,
  ADD CONSTRAINT fk_pessoas_favorita_local FOREIGN KEY (favorita_local) REFERENCES diretorio(id) ON DELETE SET NULL;
