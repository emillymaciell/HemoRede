ALTER TABLE rotas ADD CONSTRAINT duracao_rota CHECK (GREATEST(viagem,conferencia,margem)<=525600);
ALTER TABLE config ADD CONSTRAINT limites_prazos CHECK (GREATEST(alerta,reserva,campanha,pausa,janela)<=3650);
ALTER TABLE bolsas ADD CONSTRAINT uso_confirmado CHECK ((estado='Usada')=(usadoEm IS NOT NULL));
ALTER TABLE pedidos ADD CONSTRAINT ordem_datas CHECK (uso>=prazo);
ALTER TABLE itens ADD COLUMN leitura VARCHAR(32);
CREATE INDEX procura_pessoa ON presencas(pessoa,quando);
CREATE INDEX vencimento_remessa ON remessas(estado,limite);
