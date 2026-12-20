-- Somente rótulos originais da demonstração. Preserva personalizações e vínculos.
UPDATE unidades
SET nome = 'Hemocentro Coordenador (Brotas) · Simulação'
WHERE id = 1 AND nome IN ('Brotas', 'Brotas · Simulação');

UPDATE unidades
SET nome = 'Hospital Geral Roberto Santos · Simulação'
WHERE id = 3 AND nome IN ('Hospital Sul', 'Hospital Sul · Simulação');
