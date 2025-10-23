# 🤖 Bot WhatsApp Finanças

Bot para automatizar o registro de gastos financeiros via WhatsApp, salvando comprovantes no Google Drive e dados no Google Sheets.

## 📋 Funcionalidades

- **📱 WhatsApp Integration**: Recebe mensagens de um grupo específico
- **📊 Google Sheets**: Registra dados automaticamente na planilha
- **☁️ Google Drive**: Salva comprovantes de imagem na nuvem
- **💾 Backup Local**: Mantém cópia local das imagens
- **🔒 OAuth2**: Autenticação segura com sua conta Google

## 🚀 Como Usar

### **Enviar apenas texto:**

```
Alimentacao 28,80
```

→ Registra na planilha: `Alimentacao | 10 | 2025 | 28.80 | `

### **Enviar imagem com texto:**

```
[Imagem] + "Aluguel"
```

→ Salva imagem como `10_2025_Aluguel_[timestamp].jpg` + registra na planilha

### **Enviar apenas imagem:**

```
[Imagem sem texto]
```

→ Salva como `10_2025_comprovante_[timestamp].jpg`

## ⚙️ Configuração

### 1. **Clonar e Instalar**

```bash
git clone <repositorio>
cd bot-wpp
npm install
```

### 2. **Configurar Variáveis**

```bash
cp config.env.example config.env
# Edite config.env com suas informações
```

### 3. **Google Cloud Setup**

#### **3.1. Criar Projeto**

1. Acesse [Google Cloud Console](https://console.cloud.google.com)
2. Crie um novo projeto ou use existente

#### **3.2. Ativar APIs**

- **Google Sheets API**
- **Google Drive API**

#### **3.3. Criar Credenciais OAuth2**

1. `APIs & Services` → `Credentials`
2. `Create Credentials` → `OAuth 2.0 Client IDs`
3. **Application type**: `Desktop application`
4. **Download JSON** → salvar como `src/auth/credentials.json`

#### **3.4. Configurar OAuth Consent Screen**

1. `APIs & Services` → `OAuth consent screen`
2. **User Type**: External
3. **Test users**: Adicione seu email

### 4. **Google Sheets Setup**

1. Crie uma planilha com colunas:
   ```
   ITEM | MES | ANO | VALOR | LINK
   ```
2. Copie o ID da URL da planilha
3. Cole em `config.env` → `SPREADSHEET_ID`

### 5. **Google Drive Setup**

1. Crie uma pasta para comprovantes
2. Copie o ID da URL da pasta
3. Cole em `config.env` → `DRIVE_FOLDER_ID`

### 6. **WhatsApp Setup**

1. Execute o bot: `npm run start`
2. Escaneie o QR Code
3. Envie uma mensagem no grupo desejado
4. Copie o JID dos logs
5. Cole em `config.env` → `ALLOWED_GROUP_JID`

## 🏃‍♂️ Executar

### **Desenvolvimento:**

```bash
npm run dev
# ou
npx ts-node src/index.ts
```

### **Produção (Windows):**

```bash
# Clique duas vezes em:
run.bat
```

## 📁 Estrutura do Projeto

```
bot-wpp/
├── src/
│   ├── auth/
│   │   ├── credentials.json    # Credenciais OAuth2 (não commitado)
│   │   └── token.json         # Token salvo (não commitado)
│   └── index.ts              # Código principal
├── financas/
│   └── comprovantes/         # Imagens salvas localmente
├── auth/                     # Cache WhatsApp (não commitado)
├── config.env               # Configurações (não commitado)
├── config.env.example       # Exemplo de configuração
├── run.bat                  # Script para executar (Windows)
└── README.md               # Este arquivo
```

## 🔧 Configurações (config.env)

| Variável            | Descrição                      | Como Obter           |
| ------------------- | ------------------------------ | -------------------- |
| `SPREADSHEET_ID`    | ID da planilha Google Sheets   | URL da planilha      |
| `DRIVE_FOLDER_ID`   | ID da pasta Google Drive       | URL da pasta         |
| `ALLOWED_GROUP_JID` | JID do grupo WhatsApp          | Logs do bot          |
| `CREDENTIALS_PATH`  | Caminho das credenciais OAuth2 | Google Cloud Console |
| `LOCAL_FOLDER_PATH` | Pasta para backup local        | Configurável         |

## 🛠️ Troubleshooting

### **Erro OAuth2 403**

- Adicione seu email como "Test User" no OAuth consent screen
- Verifique se as APIs estão ativadas

### **Erro de Permissão Drive**

- Certifique-se que a pasta está acessível pela sua conta
- Use OAuth2, não Service Account

### **Bot não responde**

- Verifique se o `ALLOWED_GROUP_JID` está correto
- Confirme que o bot está conectado ao WhatsApp

## 📝 Scripts Disponíveis

- `npm run dev` - Executa em modo desenvolvimento
- `npm run start` - Executa o bot
- `run.bat` - Script Windows para execução

## 🔒 Segurança

- ✅ Credenciais não são commitadas (`.gitignore`)
- ✅ OAuth2 para autenticação segura
- ✅ Tokens salvos localmente
- ✅ Acesso restrito a grupo específico

## 📄 Licença

MIT License - veja LICENSE para detalhes.
