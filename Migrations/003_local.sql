ALTER TABLE pedidos ADD COLUMN fornecedor INT NULL, ADD FOREIGN KEY(fornecedor) REFERENCES unidades(id);
ALTER TABLE bolsas ADD COLUMN limiteLocal DATETIME(6) NULL;
CREATE OR REPLACE VIEW demanda AS
SELECT p.*,
 (SELECT COUNT(*) FROM itens i JOIN remessas r ON r.id=i.remessa WHERE r.pedido=p.id AND i.estado='Crédito')
 + (SELECT COUNT(*) FROM bolsas b WHERE b.localPedido=p.id AND estado='Usada') recebido,
 (SELECT COUNT(*) FROM itens i JOIN remessas r ON r.id=i.remessa WHERE r.pedido=p.id AND i.ativo IS NOT NULL)
 + (SELECT COUNT(*) FROM bolsas b WHERE b.localPedido=p.id AND estado='Reservada') comprometido
FROM pedidos p;
