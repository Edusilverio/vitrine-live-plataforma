# Próximos passos

O que está previsto para a plataforma e ainda não foi feito, em ordem de prioridade. A extração de dados tem um planejamento próprio no repositório do coletor.

## 1. Troca do sistema anterior da operação

A operação (estúdios, equipe, agenda, solicitações, pós-live, painel, alertas e performance) está pronta. Falta a virada:

- validar com a equipe as regras de prazo (mudança de equipe, observações, feedback atrasado);
- um período com os dois sistemas lado a lado, até a equipe se sentir segura;
- a data da troca e o perfil de acesso de cada pessoa;
- o cadastro da equipe com o nome igual ao usado no feedback, porque a performance reconhece a pessoa pelo nome.

## 2. Ligação da agenda com o TikTok

A maioria das marcas liga sozinha as lives da agenda às lives do TikTok. Falta:

- ligar as marcas que ainda não têm conta cadastrada (inclusive lojas oficiais que só aparecem no relatório personalizado);
- revisar uma a uma as lives que ficaram sem ligação (horário diferente, live em outra conta ou live que não aconteceu) e fixar a ligação à mão quando for o caso.

## 3. Clientes e contas (de-para)

A fonte da verdade de "qual conta é de qual cliente" passa a ser uma página de configuração na plataforma, e não uma planilha.

- **Clientes:** código fixo, nome, tipo (marca ou shopping) e se está ativo.
- **Contas do cliente:** plataforma, tipo (loja ou creator), ID da conta, nome exato no TikTok e período de vigência.
  - Trocar uma conta de cliente = encerrar a ligação antiga e abrir outra. Nada é apagado.
  - Uma conta pertence a um só cliente em cada período.
  - Toda alteração fica no histórico, com quem fez.
- **Cópia para o BigQuery** (`dim_cliente` e `cliente_contas`) na rotina diária, com views de cruzamento por vigência e uma lista de contas com dados e sem cliente.

## 4. Autorização das lojas na API do TikTok Shop

Depende do item 3 e da integração descrita no planejamento do coletor.

- Na página de clientes, um link para a loja autorizar o aplicativo da agência.
- Situação de cada loja: autorizada, pendente ou expirada.
- Todo cliente novo já entra autorizando; reautorizar só quando vencer, quando o cliente revogar ou quando houver permissões novas.

## 5. Melhorias da operação

- **Alertas críticos no sininho:** live a menos de 24 h com equipe a definir avisando também no topo, e não só na tela de alertas.
- **Grade de slots:** a agenda já calcula as janelas livres; avaliar uma visão em grade (livre, ocupado, indisponível).

## 6. Relatórios com IA

O assistente de relatórios (Gemini no Vertex AI) está liberado só para o acesso principal enquanto a qualidade é acompanhada. Próximo passo: uma permissão própria para a área de negócios, com acompanhamento do custo de uso.

## 7. Outras plataformas de venda

Shopee e Mercado Livre ficam para depois do TikTok Shop. A agenda já aceita lives dessas plataformas; falta trazer os resultados delas.
