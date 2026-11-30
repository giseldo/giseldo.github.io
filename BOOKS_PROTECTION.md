# Proteção da seção de livros

O projeto Neon criado para esta integração é `livros-protegidos` (`shiny-waterfall-71868294`), na região `aws-us-east-2`.

## Publicação do backend

A sessão do Neon CLI precisa ser renovada antes do primeiro deploy:

```powershell
neon auth
neon functions deploy livrosapi --project-id shiny-waterfall-71868294 --branch br-red-dust-ben96zzs --src books-api\src --runtime nodejs24 --wait
```

Depois, copie a URL retornada pela Function para o atributo `data-api-url` em `content/page/acesso-livros.md`.

## Exclusão de conta

Depois de entrar, a pessoa pode excluir o próprio cadastro. A página envia um `DELETE` à Function, que apaga a conta em `neon_auth."user"` (sessões e credenciais saem em cascata) e as linhas em `book_permissions`. Qualquer mudança em `books-api/src` só vale depois de um novo deploy da Function.

## Arquivos privados

Os livros protegidos devem ser enviados ao bucket privado `livros-privados`, usando as chaves listadas em `books-api/schema.sql`. Não publique esses arquivos novamente em `static/` ou no GitHub Pages.

## Aprovação de contas

Qualquer pessoa pode criar uma conta, mas ela nasce **sem acesso**. No primeiro login o backend registra o usuário em `user_approvals` com status `pending` e responde 403 enquanto ele não for aprovado. O backend exige as duas coisas: usuário `approved` **e** livro em `book_permissions`.

Depois de atualizar, execute de novo `books-api/schema.sql` (cria `user_approvals` e marca como aprovados quem já tinha livros) e publique a Function.

### Página de administração

Aprove ou recuse pedidos em `/page/admin-livros/` (não aparece no menu). Ela lista os pedidos pendentes, deixa escolher os livros a liberar e aprova ou recusa com um clique.

Apenas administradores acessam as rotas `/admin` da API. Defina nas variáveis de ambiente da Function o seu ID de usuário do Neon Auth e/ou e-mail, separados por vírgula:

```
ADMIN_USER_IDS=id1
ADMIN_EMAILS=voce@exemplo.com
```

O e-mail só funciona se o JWT do Neon Auth trouxer o campo `email`; o ID sempre funciona.

## Liberar acesso

A página `acesso-livros` tem um formulário "Criar nova conta" (`auth.signUp.email`). Para funcionar, o cadastro por e-mail e senha precisa estar habilitado no Neon Auth (console do Neon → Auth → configurações). Uma conta nova não vê nenhum livro até receber permissão. Para liberar pelo terminal, use o script `books-api/scripts/permissoes.js`. Na primeira vez, instale as dependências e faça login no Neon CLI:

```powershell
cd books-api
npm install
neon auth
```

Depois:

```powershell
npm run permissoes -- usuarios
npm run permissoes -- livros
npm run permissoes -- liberar pessoa@exemplo.com chatbots javascript
npm run permissoes -- liberar pessoa@exemplo.com todos
npm run permissoes -- remover pessoa@exemplo.com chatbots
```

O comando `liberar` também marca a conta como aprovada. Se preferir não usar o Neon CLI, defina a variável de ambiente `DATABASE_URL`. Remover uma permissão impede novos links, mas um link já gerado vale até expirar.

Como alternativa manual, pegue o ID do usuário no Neon Auth e associe os livros na tabela `book_permissions`:

```sql
UPDATE user_approvals SET status = 'approved', decided_at = now() WHERE user_id = 'ID_DO_USUARIO_NEON';
INSERT INTO book_permissions (user_id, book_id)
VALUES ('ID_DO_USUARIO_NEON', 'chatbots')
ON CONFLICT DO NOTHING;
```

O backend verifica o JWT, consulta essa tabela e cria um link assinado com validade de 5 minutos. O bucket nunca é acessado diretamente pelo navegador sem autorização.
