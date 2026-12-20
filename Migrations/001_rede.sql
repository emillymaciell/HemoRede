CREATE TABLE IF NOT EXISTS config (
 id INT PRIMARY KEY, alerta INT NOT NULL DEFAULT 72, reserva INT NOT NULL DEFAULT 24,
 campanha INT NOT NULL DEFAULT 7, pausa INT NOT NULL DEFAULT 7, janela INT NOT NULL DEFAULT 14,
 afinidade INT NOT NULL DEFAULT 50, presenca INT NOT NULL DEFAULT 30, tempo INT NOT NULL DEFAULT 20,
 CHECK(alerta>0 AND reserva>0 AND campanha>0 AND pausa>0 AND janela>0),
 CHECK(afinidade+presenca+tempo=100 AND LEAST(afinidade,presenca,tempo)>=0)
);
INSERT IGNORE INTO config(id) VALUES(1);
CREATE TABLE IF NOT EXISTS tipos(tipo CHAR(3) PRIMARY KEY);
INSERT IGNORE INTO tipos VALUES('O-'),('O+'),('A-'),('A+'),('B-'),('B+'),('AB-'),('AB+');
CREATE TABLE IF NOT EXISTS unidades(
 id INT AUTO_INCREMENT PRIMARY KEY,nome VARCHAR(90) UNIQUE NOT NULL, coleta BOOL NOT NULL,
 ativa BOOL NOT NULL DEFAULT 1, recebe BOOL NOT NULL DEFAULT 1, horario VARCHAR(120) NOT NULL,
 inicio DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS parametros(
 unidade INT NOT NULL,tipo CHAR(3) NOT NULL,minimo INT NOT NULL CHECK(minimo>0),
 limiar INT, automatica BOOL NOT NULL DEFAULT 0, PRIMARY KEY(unidade,tipo),
 FOREIGN KEY(unidade) REFERENCES unidades(id),FOREIGN KEY(tipo) REFERENCES tipos(tipo),
 CHECK(limiar IS NULL OR limiar>=minimo), CHECK(NOT automatica OR limiar IS NOT NULL)
);
CREATE TABLE IF NOT EXISTS rotas(
 origem INT NOT NULL,destino INT NOT NULL,viagem INT NOT NULL,conferencia INT NOT NULL,margem INT NOT NULL,
 PRIMARY KEY(origem,destino),FOREIGN KEY(origem) REFERENCES unidades(id), FOREIGN KEY(destino) REFERENCES unidades(id),
 CHECK(origem<>destino AND LEAST(viagem,conferencia,margem)>=0 AND viagem+conferencia>0)
);
CREATE TABLE IF NOT EXISTS pessoas(
 id INT AUTO_INCREMENT PRIMARY KEY,nome VARCHAR(100) NOT NULL,cpf CHAR(11) UNIQUE NOT NULL,
 nascimento DATE NOT NULL,tipo CHAR(3) NOT NULL,sexo ENUM('M','F'),aceita BOOL NOT NULL DEFAULT 0,
 favorita INT,cep CHAR(8), FOREIGN KEY(favorita) REFERENCES unidades(id),FOREIGN KEY(tipo) REFERENCES tipos(tipo)
);
CREATE TABLE IF NOT EXISTS contas(
 id INT AUTO_INCREMENT PRIMARY KEY,email VARCHAR(180) UNIQUE NOT NULL,senha VARCHAR(255) NOT NULL,
 papel ENUM('operador','admin','doador') NOT NULL, unidade INT,pessoa INT UNIQUE,ativa BOOL DEFAULT 1,
 FOREIGN KEY(unidade) REFERENCES unidades(id), FOREIGN KEY(pessoa) REFERENCES pessoas(id),
 CHECK((papel='operador')=(unidade IS NOT NULL) AND (papel='doador')=(pessoa IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS sessoes(
 token CHAR(64) PRIMARY KEY,conta INT NOT NULL, fim DATETIME NOT NULL, FOREIGN KEY(conta) REFERENCES contas(id)
);
CREATE TABLE IF NOT EXISTS pedidos(
 id INT AUTO_INCREMENT PRIMARY KEY,referencia VARCHAR(32) UNIQUE NOT NULL,destino INT NOT NULL,
 tipo CHAR(3) NOT NULL,quantidade INT NOT NULL CHECK(quantidade>0),motivo VARCHAR(240) NOT NULL,
 prazo DATETIME(6) NOT NULL,uso DATETIME(6) NOT NULL,fechado BOOL NOT NULL DEFAULT 0,
 aberto CHAR(3) AS (IF(fechado,NULL,tipo)) STORED, UNIQUE(destino,aberto),
 FOREIGN KEY(destino) REFERENCES unidades(id),FOREIGN KEY(tipo) REFERENCES tipos(tipo)
);
CREATE TABLE IF NOT EXISTS remessas(
 id INT AUTO_INCREMENT PRIMARY KEY,pedido INT NOT NULL,origem INT NOT NULL,limite DATETIME(6) NOT NULL,
 parametros JSON NOT NULL,estado ENUM('Reservada','Cancelada','Em trânsito','Divergência','Recebida','Encerrada com divergência') NOT NULL,
 atraso BOOL DEFAULT 0,FOREIGN KEY(pedido) REFERENCES pedidos(id),FOREIGN KEY(origem) REFERENCES unidades(id)
);
CREATE TABLE IF NOT EXISTS campanhas(
 id INT AUTO_INCREMENT PRIMARY KEY,unidade INT NOT NULL,tipo CHAR(3) NOT NULL,estado ENUM('Rascunho','Ativa','Encerrada','Cancelada') NOT NULL,
 fim DATETIME(6), preventiva BOOL NOT NULL, aberta CHAR(3) AS (IF(estado='Ativa',tipo,NULL)) STORED,
 UNIQUE(unidade,aberta),FOREIGN KEY(unidade) REFERENCES unidades(id),FOREIGN KEY(tipo) REFERENCES tipos(tipo)
);
CREATE TABLE IF NOT EXISTS convites(
 id INT AUTO_INCREMENT PRIMARY KEY,campanha INT NOT NULL,pessoa INT NOT NULL,
 resposta ENUM('Aguardando resposta','Pretendo ir','Não posso agora') NOT NULL DEFAULT 'Aguardando resposta',
 respondido DATETIME(6),ausente BOOL NOT NULL DEFAULT 0,criterio JSON NOT NULL,
 UNIQUE(campanha,pessoa),FOREIGN KEY(campanha) REFERENCES campanhas(id),FOREIGN KEY(pessoa) REFERENCES pessoas(id)
);
CREATE TABLE IF NOT EXISTS presencas(
 id INT AUTO_INCREMENT PRIMARY KEY,unidade INT NOT NULL,pessoa INT NOT NULL,convite INT UNIQUE,quando DATETIME(6) NOT NULL,
 FOREIGN KEY(unidade) REFERENCES unidades(id),FOREIGN KEY(pessoa) REFERENCES pessoas(id),FOREIGN KEY(convite) REFERENCES convites(id)
);
CREATE TABLE IF NOT EXISTS doacoes(
 id INT AUTO_INCREMENT PRIMARY KEY,presenca INT NOT NULL UNIQUE,quando DATETIME(6) NOT NULL,
 estado ENUM('Aguardando liberação','Liberada','Descartada') NOT NULL DEFAULT 'Aguardando liberação',
 FOREIGN KEY(presenca) REFERENCES presencas(id)
);
CREATE TABLE IF NOT EXISTS bolsas(
 id VARCHAR(32) PRIMARY KEY,unidade INT NOT NULL,tipo CHAR(3) NOT NULL,validade DATETIME(6) NOT NULL,
 estado ENUM('Livre','Reservada','Em trânsito','Divergência','Usada','Descartada','Baixa') NOT NULL,
 doacao INT UNIQUE, localPedido INT, usadoEm DATETIME(6),
 FOREIGN KEY(unidade) REFERENCES unidades(id),FOREIGN KEY(tipo) REFERENCES tipos(tipo),
 FOREIGN KEY(doacao) REFERENCES doacoes(id),FOREIGN KEY(localPedido) REFERENCES pedidos(id),
 INDEX(unidade,tipo,estado,validade)
);
CREATE TABLE IF NOT EXISTS itens(
 remessa INT NOT NULL, bolsa VARCHAR(32) NOT NULL,estado ENUM('Reservada','Cancelada','Em trânsito','Divergência','Crédito','Baixa') NOT NULL,
 motivo VARCHAR(240),ativo VARCHAR(32) AS (IF(estado IN ('Reservada','Em trânsito','Divergência'),bolsa,NULL)) STORED UNIQUE,
 PRIMARY KEY(remessa,bolsa),FOREIGN KEY(remessa) REFERENCES remessas(id),FOREIGN KEY(bolsa) REFERENCES bolsas(id)
);
CREATE TABLE IF NOT EXISTS eventos(
 id BIGINT AUTO_INCREMENT PRIMARY KEY,autor INT,unidade INT,quando DATETIME(6) NOT NULL,objeto VARCHAR(60) NOT NULL,
 acao VARCHAR(80) NOT NULL,motivo TEXT,FOREIGN KEY(autor) REFERENCES contas(id),FOREIGN KEY(unidade) REFERENCES unidades(id),
 INDEX(objeto)
);
CREATE TABLE IF NOT EXISTS comandos(
 autor INT NOT NULL,chave CHAR(36) NOT NULL,assinatura CHAR(64) NOT NULL,resultado JSON NOT NULL,
 PRIMARY KEY(autor,chave),FOREIGN KEY(autor) REFERENCES contas(id)
);
