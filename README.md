# Agent Vistra - Julia

Backend Node.js/TypeScript para o agente de IA "Julia" da VistraIA. Julia atua como recepcionista virtual via WhatsApp, usando Evolution API para comunicacao, Google Gemini para processamento de linguagem natural, e Supabase como banco de dados.

## Stack Tecnologica

- **Runtime:** Node.js 20+ / TypeScript 5.6+
- **Framework:** Express 4.21
- **Banco de Dados:** Supabase (PostgreSQL)
- **IA:** Google Gemini (gemini-2.0-flash)
- **WhatsApp:** Evolution API

## Estrutura do Projeto

```
agent-vistra/
├── src/
│   ├── config/           # Configuracoes (env, supabase, gemini)
│   ├── modules/
│   │   ├── webhook/      # Recebimento de mensagens
│   │   ├── message-buffer/   # Sistema de debounce
│   │   ├── conversation/ # Historico de conversas
│   │   ├── ai/           # Integracao Gemini
│   │   ├── scheduling/   # Agendamento de reunioes
│   │   ├── whatsapp/     # Evolution API
│   │   └── lead/         # Gestao de leads
│   ├── shared/           # Utils e middlewares
│   ├── routes/           # Rotas da API
│   ├── app.ts
│   └── server.ts
├── sql/migrations/       # Scripts SQL para Supabase
└── package.json
```

## Instalacao

1. Clone o repositorio e instale as dependencias:

```bash
cd agent-vistra
npm install
```

2. Configure as variaveis de ambiente:

```bash
cp .env.example .env
# Edite o arquivo .env com suas credenciais
```

3. Execute as migrations no Supabase:
   - Acesse o SQL Editor no Supabase Dashboard
   - Execute os scripts em `sql/migrations/` na ordem numerica

4. Configure o webhook na Evolution API:
   - URL: `http://seu-servidor:3000/webhook/message`
   - Eventos: `MESSAGES_UPSERT`

## Executando

### Desenvolvimento

```bash
npm run dev
```

### Producao

```bash
npm run build
npm start
```

## Endpoints

| Metodo | Endpoint | Descricao |
|--------|----------|-----------|
| POST | /webhook/message | Recebe mensagens da Evolution API |
| GET | /health | Health check basico |
| GET | /health/ready | Readiness check (DB + WhatsApp) |
| GET | /webhook/test | Teste do endpoint webhook |

## Fluxo de Funcionamento

1. Usuario envia mensagem no WhatsApp
2. Evolution API envia webhook para `/webhook/message`
3. Buffer Service acumula mensagens (debounce 15s)
4. Apos 15s sem novas mensagens, processa:
   - Carrega/cria lead
   - Busca historico de conversa
   - Gera resposta com Gemini
   - Verifica intencao de agendamento
   - Salva mensagens
   - Envia resposta via Evolution API

## Personalidade da Julia

Julia e a assistente virtual da VistraIA com as seguintes caracteristicas:
- Profissional, moderna e empatica
- Mensagens curtas e diretas (2-3 frases)
- Sem markdown ou emojis em excesso
- Foco em qualificacao de leads e agendamento

## Agendamento

- Horario comercial: 07:01 as 22:59
- Reunioes de 1 hora
- Validacao automatica de conflitos
- Sugestao de horarios alternativos

## Variaveis de Ambiente

| Variavel | Descricao | Obrigatoria |
|----------|-----------|-------------|
| NODE_ENV | Ambiente (development/production) | Nao |
| PORT | Porta do servidor | Nao (default: 3000) |
| SUPABASE_URL | URL do projeto Supabase | Sim |
| SUPABASE_SERVICE_ROLE_KEY | Chave de servico Supabase | Sim |
| GEMINI_API_KEY | API Key do Google Gemini | Sim |
| GEMINI_MODEL | Modelo Gemini | Nao (default: gemini-2.0-flash) |
| EVOLUTION_API_URL | URL da Evolution API | Sim |
| EVOLUTION_API_KEY | API Key da Evolution | Sim |
| EVOLUTION_INSTANCE_NAME | Nome da instancia WhatsApp | Nao (default: agentvistra) |
| MESSAGE_BUFFER_MS | Tempo de debounce em ms | Nao (default: 15000) |
| DEFAULT_TIMEZONE | Timezone | Nao (default: America/Sao_Paulo) |
