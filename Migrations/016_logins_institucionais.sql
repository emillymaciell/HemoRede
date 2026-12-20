-- Altera apenas os identificadores originais das contas institucionais da demo.
UPDATE contas
SET email = CASE unidade
    WHEN 1 THEN 'brotas@hemocentro'
    WHEN 2 THEN 'suburbio@hospital'
    WHEN 3 THEN 'robertosantos@hospital'
    WHEN 4 THEN 'norte@hemocentro'
END
WHERE papel = 'operador' AND (
    (unidade = 1 AND email = 'brotas@demo.test') OR
    (unidade = 2 AND email = 'destino@demo.test') OR
    (unidade = 3 AND email = 'sul@demo.test') OR
    (unidade = 4 AND email = 'norte@demo.test')
);