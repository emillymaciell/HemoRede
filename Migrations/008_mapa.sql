ALTER TABLE diretorio ADD COLUMN buscaMapa VARCHAR(160);
UPDATE diretorio SET imagem='roberto.png' WHERE imagem='roberto';
UPDATE diretorio SET imagem='suburbio.png' WHERE imagem='suburbio';
UPDATE diretorio SET imagem='hemoba.webp', buscaMapa='Hemocentro Coordenador Hemoba' WHERE id=3;
UPDATE diretorio SET imagem='osid.webp', buscaMapa='Hospital Santo Antônio, Largo de Roma' WHERE id=4;
UPDATE diretorio SET imagem='doacao.webp' WHERE id=5;
UPDATE diretorio SET imagem='rafael.jpg', buscaMapa='Banco de Sangue de Salvador São Rafael' WHERE id=6;
