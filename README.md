# Sistema de EPi - Feito Por Diogo Faqueti Bennertz, Patrick Leonardo Ruchinski e Eduardo Henrique Scheidt.
[![Download](https://img.shields.io/badge/Download-Windows-blue?style=for-the-badge)](https://github.com/diogobennertz/Sistema-de-EPi/releases/latest)

## Publicar na Vercel

A versão web usa a tela em `Projetos/epi-sistema/epi-sistema/src/main/resources/static/index.html`
e uma API em Node.js (`api/` e `lib/`) com banco **Postgres**. A versão Java/MySQL continua no repositório para uso local.

1. Na Vercel: **Add New → Project** e importe este repositório (não precisa mudar nenhuma configuração).
2. No projeto: **Storage → Create Database → Neon (Postgres)** e conecte ao projeto. Isso cria a variável `DATABASE_URL`.
3. Em **Settings → Environment Variables**, crie `ADMIN_SENHA` com a senha do primeiro administrador.
4. Faça um **Redeploy**. As tabelas são criadas sozinhas no primeiro acesso.
5. Entre com `admin@epi.local` e a senha definida em `ADMIN_SENHA`.

Para testar localmente: `npm install` e `DATABASE_URL=postgres://... npm run dev` (abre em http://localhost:3000).


<img width="1241" height="1754" alt="01_regras_de_negocio-1" src="https://github.com/user-attachments/assets/d209e34b-9897-498a-bf4b-eac86755d1ef" />
<img width="1241" height="1754" alt="01_regras_de_negocio-2" src="https://github.com/user-attachments/assets/38bb7d16-9454-4ff7-ac8e-c27aaf3aaee7" />
<img width="1241" height="1754" alt="01_regras_de_negocio-3" src="https://github.com/user-attachments/assets/188cea3f-c46d-497d-abff-8ed544b04d79" />
<img width="1241" height="1754" alt="03_requisitos_nao_funcionais-1" src="https://github.com/user-attachments/assets/3df4aafe-f389-4d00-9ede-a04d84142900" />
<img width="1241" height="1754" alt="03_requisitos_nao_funcionais-2" src="https://github.com/user-attachments/assets/30e50956-a495-432b-8c21-04300dbfac35" />
<img width="1241" height="1754" alt="02_requisitos_funcionais-1" src="https://github.com/user-attachments/assets/d796fed6-745b-44b8-bf7e-db738a66d22c" />
<img width="1241" height="1754" alt="02_requisitos_funcionais-2" src="https://github.com/user-attachments/assets/8ca8582f-aa8f-48b9-9b83-465d5e6072a5" />
<img width="1241" height="1754" alt="02_requisitos_funcionais-3" src="https://github.com/user-attachments/assets/edaddd75-752b-41a4-b474-be94544fd332" />
<img width="1241" height="1754" alt="06_diagrama_funcionamento_do_sistema-1" src="https://github.com/user-attachments/assets/37448307-7545-4f01-a4e3-7b36450b51e1" />
<img width="1241" height="1754" alt="06_diagrama_funcionamento_do_sistema-2" src="https://github.com/user-attachments/assets/4a745166-e33a-43ae-9618-14fe16d2da32" />
<img width="1241" height="1754" alt="06_diagrama_funcionamento_do_sistema-3" src="https://github.com/user-attachments/assets/9621dbdf-faf8-4291-beb0-5d583c9914fd" />
<img width="1241" height="1754" alt="06_diagrama_funcionamento_do_sistema-4" src="https://github.com/user-attachments/assets/131e4194-a049-4f62-b52d-0634ee1d4287" />
<img width="1754" height="1241" alt="05_diagrama_de_classes-1" src="https://github.com/user-attachments/assets/d8710d72-8c7d-4136-98c5-ad315a7b7b91" />
<img width="1754" height="1241" alt="05_diagrama_de_classes-2" src="https://github.com/user-attachments/assets/184d2e9b-d941-4c31-bf2a-49dfc5c88163" />
<img width="1754" height="1241" alt="05_diagrama_de_classes-3" src="https://github.com/user-attachments/assets/9ef332d4-020c-4cb4-bdf4-67e36471dd49" />
<img width="1241" height="1754" alt="04_diagrama_de_casos_de_uso-1" src="https://github.com/user-attachments/assets/4fa989db-2d07-4ab6-a7b6-1c1cc780e451" />
<img width="1241" height="1754" alt="04_diagrama_de_casos_de_uso-2" src="https://github.com/user-attachments/assets/31e45f9f-1686-45dd-8ad0-cfbf5aa96b1f" />




