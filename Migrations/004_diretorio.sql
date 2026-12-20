CREATE TABLE IF NOT EXISTS diretorio(id INT PRIMARY KEY,nome VARCHAR(100),bairro VARCHAR(48),endereco VARCHAR(160),horario VARCHAR(160),cep CHAR(8),lat DOUBLE,lng DOUBLE,imagem VARCHAR(40));
INSERT IGNORE INTO diretorio VALUES
(1,'Hospital Geral Roberto Santos','Cabula','Rua Direta do Saboeiro, s/n','Segunda a sexta, das 8h às 12h e das 13h às 17h','41180000',-12.952,-38.457,'roberto'),
(2,'Hospital do Subúrbio','Periperi','Rua das Pedrinhas, s/n','Segunda a sexta, das 7h30 às 12h e das 13h às 16h30','40725000',-12.867,-38.466,'suburbio'),
(3,'Hemocentro Coordenador','Brotas','Ladeira do Hospital Geral, s/n','Segunda a sexta, 7h30 às 18h30. Sábado, 7h30 às 16h30','40286000',-12.991,-38.488,NULL),
(4,'Hospital Santo Antônio / Obras Sociais Irmã Dulce','Largo de Roma','Av. Dendezeiros do Bonfim, 161','Segunda a sexta, 7h10 às 11h30 e 13h às 16h','40415000',-12.936,-38.508,NULL),
(5,'Pulsa Bahia','Iguatemi','Av. Antônio Carlos Magalhães, 4009, Edifício Empire Center','Segunda a sexta, 7h às 16h. Sábado, 8h às 12h, sujeito à lotação','40280000',-12.977,-38.457,NULL),
(6,'Banco de Sangue de Salvador — São Rafael','São Marcos','Av. São Rafael, 2152, Hospital São Rafael','Todos os dias, 7h às 18h, inclusive feriados','41253000',-12.922,-38.425,NULL);
