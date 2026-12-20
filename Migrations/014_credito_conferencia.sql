-- O vínculo localPedido fica preservado para auditoria de registros antigos.
-- Somente os itens de remessa participam dos saldos da rede.
CREATE OR REPLACE VIEW demanda AS
SELECT p.*,
 (SELECT COUNT(*) FROM itens i JOIN remessas r ON r.id=i.remessa
  WHERE r.pedido=p.id AND i.estado='Crédito') recebido,
 (SELECT COUNT(*) FROM itens i JOIN remessas r ON r.id=i.remessa
  WHERE r.pedido=p.id AND i.ativo IS NOT NULL) comprometido
FROM pedidos p;
