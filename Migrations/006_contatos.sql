ALTER TABLE diretorio ADD COLUMN telefone VARCHAR(24), ADD COLUMN observacao VARCHAR(220);
UPDATE diretorio SET telefone='(71) 3116-5643',observacao='A unidade de coleta fica no hospital. Confirme a entrada e o funcionamento com a equipe antes de sair.' WHERE id=1;
UPDATE diretorio SET telefone='(71) 3217-8824',observacao='Procure a unidade de coleta da Hemoba dentro do hospital.' WHERE id=2;
