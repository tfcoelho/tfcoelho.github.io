# Publicar o quadro da festa

O site continua a ser ficheiros estáticos, mas as novas escolhas têm de passar
por uma Cloud Function Firebase para validar nomes, reservas e permissões de
remoção. Publicar apenas os ficheiros do site não activa estas regras.

## Primeira publicação da API

No terminal, a partir desta pasta (`2027/`), com acesso ao projeto Firebase
`pda-2627`:

```sh
cd 2027
firebase login
firebase deploy --only functions,database --project pda-2627
```

O projeto Firebase tem de ter o plano Blaze activo para executar Cloud
Functions. A função `festa` usa a identidade de serviço do Firebase; não é
necessário criar, guardar ou enviar chaves privadas.

## Ver o site com o backend local

Para experimentar já, inicia o servidor local de teste:

```sh
npm run dev --prefix functions
```

Noutro terminal, serve o site:

```sh
cd 2027
python3 -m http.server 8000
```

Abre `http://localhost:8000/?emulator` ou
`http://127.0.0.1:8000/?emulator`. Este servidor usa a mesma lógica da API de
produção, com uma base de dados temporária em memória e exemplos de coisas já
prometidas. A base Firebase real não é lida nem alterada. A identidade escolhida
fica guardada no navegador e é recuperada nas visitas seguintes enquanto o
servidor de teste estiver ligado; os dados de teste reiniciam quando pára.

Se também quiseres testar o runtime oficial da Firebase, instala as
dependências em `functions/` e inicia `firebase emulators:start --only
functions,database --project pda-2627`. A Firebase Emulator Suite requer Java.

As regras de `database.rules.json` mantêm a leitura pública que a lista antiga
já usava em `/festa`, bloqueiam escritas directas e deixam a nova API gerir
`/organizacao` no servidor. A lista antiga fica no mesmo formato e não é
copiada, convertida ou apagada.

## Ficheiros do site

Publica no alojamento estático todos os ficheiros de `2027/`: em particular
`index.html`, `board.html`, `board.css`, `app.js`, `board.js`, `catalog.js`,
`comum.js`, `papel.js`, `creditos.html`, e as pastas `gente/` e `lisboa/`.
`index.html` mantém a cena com o percurso controlado pelo scroll; o quadro
“Quem leva o quê” abre em `board.html`. Os ficheiros de configuração e código
da função (`firebase.json`, `.firebaserc`, `database.rules.json` e `functions/`)
são para o Firebase, não para a pasta pública do alojamento.

Para alterações futuras:

```sh
firebase deploy --only functions --project pda-2627
```

Publica `database.rules.json` só se as regras tiverem sido revistas para
preservar outras partes da base de dados usadas pelo projeto.
