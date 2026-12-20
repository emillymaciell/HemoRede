CREATE OR REPLACE VIEW demanda AS
SELECT p.*,
 (SELECT COUNT(*) FROM itens i JOIN remessas r ON r.id=i.remessa WHERE r.pedido=p.id AND i.estado='Crédito')
 + (SELECT COUNT(*) FROM bolsas b WHERE b.localPedido=p.id) recebido,
 (SELECT COUNT(*) FROM itens i JOIN remessas r ON r.id=i.remessa WHERE r.pedido=p.id AND i.ativo IS NOT NULL) comprometido
FROM pedidos p;
