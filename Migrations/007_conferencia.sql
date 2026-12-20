-- Nulos nas remessas antigas, para não inferir saldos a partir do estoque atual.
ALTER TABLE remessas
 ADD COLUMN antesConferencia INT NULL,
 ADD COLUMN depoisConferencia INT NULL,
 ADD COLUMN conferidaEm DATETIME(6) NULL,
 ADD CONSTRAINT saldo_conferencia CHECK (
    (antesConferencia IS NULL AND depoisConferencia IS NULL AND conferidaEm IS NULL)
    OR (antesConferencia IS NOT NULL AND depoisConferencia IS NOT NULL AND conferidaEm IS NOT NULL
        AND antesConferencia>=0 AND depoisConferencia>=antesConferencia)
 );
