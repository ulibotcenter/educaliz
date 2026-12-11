# Academia Arcana

App educativo (TanStack Start) de prática de matemática, língua e inglês.

## Monitoramento (Sentry)

Erros e traces usam o SDK oficial `@sentry/tanstackstart-react` no navegador e no servidor. Se o DSN estiver vazio ou ausente, o SDK não inicia e a aplicação segue normal, sem erro.

| Variável            | Onde                             | Obrigatória                    |
| ------------------- | -------------------------------- | ------------------------------ |
| `VITE_SENTRY_DSN`   | Cliente, embutida no build       | Não. Vazia desliga o cliente.  |
| `SENTRY_DSN`        | Servidor, lida na inicialização  | Não. Vazia desliga o servidor. |
| `SENTRY_AUTH_TOKEN` | Upload de source maps no build   | Não. O build conclui sem ela.  |
| `SENTRY_ORG`        | Organização, só para source maps | Não.                           |
| `SENTRY_PROJECT`    | Projeto, só para source maps     | Não.                           |

Privacidade (o app pode ser usado por crianças):

- `sendDefaultPii: false`
- sem Session Replay
- `tracesSampleRate: 0.1`
- `beforeSend`, `beforeSendTransaction` e `beforeSendSpan` removem usuário, cookies, cabeçalhos de autenticação, corpos de requisição, query string e parâmetros de SQL
- não coleta corpos HTTP, cookies, cabeçalhos, dados de usuário nem conteúdo de IA

Não coloque nome de aluno, e-mail ou resposta de exercício em mensagens de erro: o texto da exceção ainda é enviado.
