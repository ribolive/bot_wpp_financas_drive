import makeWASocket, { useMultiFileAuthState, downloadContentFromMessage } from '@whiskeysockets/baileys'
import fs from 'fs'
import path from 'path'
import { google } from 'googleapis'
import chalk from 'chalk'
import dotenv from 'dotenv'

// Carrega variáveis de ambiente
dotenv.config({ path: './config.env' })

const meses = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

// === Configurações do arquivo config.env ===
const SPREADSHEET_ID = process.env.SPREADSHEET_ID || ''
const FOLDER_ID = process.env.DRIVE_FOLDER_ID || ''
const RANGE = process.env.SHEET_RANGE || 'A:E'
const allowedGroup = process.env.ALLOWED_GROUP_JID || ''
const credentialsPath = process.env.CREDENTIALS_PATH || './src/auth/credentials.json'
const tokenPath = process.env.TOKEN_PATH || './src/auth/token.json'
const localFolderPath = process.env.LOCAL_FOLDER_PATH || './financas/comprovantes'

// Validação das variáveis obrigatórias
if (!SPREADSHEET_ID || !FOLDER_ID || !allowedGroup) {
  console.error(chalk.red('❌ Variáveis de ambiente obrigatórias não configuradas!'))
  console.log(chalk.yellow('💡 Verifique o arquivo config.env:'))
  console.log(chalk.yellow('   - SPREADSHEET_ID'))
  console.log(chalk.yellow('   - DRIVE_FOLDER_ID'))
  console.log(chalk.yellow('   - ALLOWED_GROUP_JID'))
  process.exit(1)
}


// Verifica se o arquivo de credenciais OAuth2 existe

if (!fs.existsSync(credentialsPath)) {
  console.error(chalk.red('❌ Arquivo de credenciais OAuth2 não encontrado:'), credentialsPath)
  console.log(chalk.yellow('💡 Você precisa:'))
  console.log(chalk.yellow('   1. Ir no Google Cloud Console'))
  console.log(chalk.yellow('   2. APIs & Services > Credentials'))
  console.log(chalk.yellow('   3. Criar OAuth 2.0 Client ID (Desktop Application)'))
  console.log(chalk.yellow('   4. Baixar o JSON e salvar como: src/auth/credentials.json'))
  process.exit(1)
}

// Configuração OAuth2
const credentials = JSON.parse(fs.readFileSync(credentialsPath, 'utf8'))
const { client_secret, client_id, redirect_uris } = credentials.installed || credentials.web

const oAuth2Client = new google.auth.OAuth2(client_id, client_secret, redirect_uris[0])

// Carrega token salvo ou solicita autorização
async function authorize() {
  if (fs.existsSync(tokenPath)) {
    const token = JSON.parse(fs.readFileSync(tokenPath, 'utf8'))
    oAuth2Client.setCredentials(token)
    console.log(chalk.green('✅ Token OAuth2 carregado'))
    return oAuth2Client
  }

  // Primeira vez - precisa autorizar
  const authUrl = oAuth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: [
      'https://www.googleapis.com/auth/spreadsheets',
      'https://www.googleapis.com/auth/drive.file' // Escopo mais restrito
    ]
  })

  console.log(chalk.yellow('🔐 Primeira execução - Autorização necessária:'))
  console.log(chalk.cyan('Abra este link no navegador:'), authUrl)
  console.log(chalk.yellow('Após autorizar, cole o código aqui e pressione Enter:'))
  
  // Aguarda input do usuário
  process.stdout.write('Código: ')
  const code = await new Promise<string>((resolve) => {
    process.stdin.once('data', (data) => resolve(data.toString().trim()))
  })

  try {
    const { tokens } = await oAuth2Client.getToken(code)
    oAuth2Client.setCredentials(tokens)
    
    // Salva o token para próximas execuções
    fs.writeFileSync(tokenPath, JSON.stringify(tokens))
    console.log(chalk.green('✅ Token OAuth2 salvo com sucesso!'))
    
    return oAuth2Client
  } catch (error) {
    console.error(chalk.red('❌ Erro ao obter token:'), error)
    process.exit(1)
  }
}

// Inicialização será feita após autorização OAuth2
let sheets: any
let drive: any

// === Upload para Drive ===
async function uploadToDrive(filePath: string, folderId: string, fileName: string): Promise<string> {
  try {
    console.log(chalk.blue('[Drive]'), `Tentando enviar: ${fileName}`)
    
    // Primeira tentativa: sem pasta específica (raiz do Drive)
    let requestBody: any = { name: fileName }
    
    // Se folderId for fornecido, tenta usar a pasta
    if (folderId && folderId !== 'root') {
      requestBody.parents = [folderId]
      console.log(chalk.blue('[Drive]'), `Tentando salvar na pasta: ${folderId}`)
    } else {
      console.log(chalk.blue('[Drive]'), `Salvando na raiz do Drive`)
    }
    
    const response = await drive.files.create({
      requestBody,
      media: { body: fs.createReadStream(filePath) },
      fields: 'id, webViewLink',
      supportsAllDrives: true,
    })
    console.log(chalk.green('✅ Arquivo enviado para Drive:'), response.data.webViewLink)
    return response.data.webViewLink || ''
  } catch (err: any) {
    console.log(chalk.red('[Drive Debug]'), 'Erro completo:', {
      code: err.code,
      status: err.status,
      message: err.message,
      details: err.response?.data?.error
    })
    
    // Se falhou com pasta, tenta na raiz
    if (err.code === 403 && folderId && folderId !== 'root') {
      console.log(chalk.yellow('⚠️ Falha na pasta, tentando raiz do Drive...'))
      return uploadToDrive(filePath, 'root', fileName)
    }
    
    if (err.code === 403) {
      console.log(chalk.yellow('⚠️ Sem permissão para enviar ao Drive.'))
      console.log(chalk.yellow('💡 Para contas pessoais, considere usar OAuth2 ao invés de Service Account'))
    } else {
      console.error(chalk.red('❌ Erro ao enviar arquivo para Drive:'), err.message || err)
    }
    return ''
  }
}

// === Testa conexão Drive ===
async function testarConexaoDrive(folderId: string): Promise<boolean> {
  try {
    console.log('🔎 Testando conexão com Google Drive...')
    
    // Tenta listar arquivos na pasta para verificar permissões
    const response = await drive.files.list({
      q: `'${folderId}' in parents`,
      fields: 'files(id, name)',
      pageSize: 5
    })
    
    console.log('✅ Conexão bem-sucedida com Google Drive!')
    console.log(`📁 Pasta contém ${response.data.files?.length || 0} arquivos`)
    
    return true
  } catch (err: any) {
    console.error('❌ Falha ao conectar com Google Drive:', err.message || err)
    if (err.code === 403) {
      console.log(chalk.red('🚫 Problema de permissão detectado!'))
      console.log(chalk.yellow('💡 Verifique se a conta de serviço tem acesso à pasta'))
    }
    return false
  }
}

// === Testa conexão Sheets ===
async function testarConexaoSheets(spreadsheetId: string): Promise<boolean> {
  try {
    console.log('🔎 Testando conexão com Google Sheets...')
    const response = await sheets.spreadsheets.values.get({ spreadsheetId, range: 'A1' })
    console.log('✅ Conexão bem-sucedida com Google Sheets!')
    console.log('Valor de A1:', response.data.values?.[0]?.[0] || '(vazio)')
    return true
  } catch (err) {
    console.error('❌ Falha ao conectar com Google Sheets:', err)
    return false
  }
}

// === Adiciona linha na planilha ===
async function appendRow(values: string[]) {
  console.log(chalk.blue('[Sheets]'), 'Adicionando linha:', values)
  try {
    await sheets.spreadsheets.values.append({
      spreadsheetId: SPREADSHEET_ID,
      range: RANGE,
      valueInputOption: 'RAW',
      requestBody: { values: [values] }
    })
    console.log(chalk.green('[Sheets] Linha adicionada com sucesso!'))
  } catch (err) {
    console.error(chalk.red('[Sheets] Erro ao adicionar linha:'), err)
  }
}

// === Bot principal ===
async function startBot() {
  console.log(chalk.yellow('============================='))
  console.log(chalk.yellow('🚀 Iniciando Bot Finanças'))
  console.log(chalk.yellow('============================='))

  // Autoriza OAuth2 e inicializa APIs
  console.log(chalk.blue('🔐 Configurando autenticação OAuth2...'))
  const auth = await authorize()
  
  // Inicializa APIs com OAuth2
  sheets = google.sheets({ version: 'v4', auth })
  drive = google.drive({ version: 'v3', auth })
  
  console.log(chalk.green('✅ APIs Google inicializadas com OAuth2'))

  if (!(await testarConexaoSheets(SPREADSHEET_ID))) return
  
  // Testa conexão com Drive (agora com OAuth2)
  console.log(chalk.blue('🔄 Testando Google Drive com OAuth2...'))
  await testarConexaoDrive(FOLDER_ID)

  const { state, saveCreds } = await useMultiFileAuthState('auth')
  const sock = makeWASocket({ auth: state })
  sock.ev.on('creds.update', saveCreds)

  sock.ev.on('connection.update', (update) => {
    const { connection, qr } = update
    if (qr) console.log(chalk.cyan('[QR] Escaneie o QR code com WhatsApp Web'), qr)
    if (connection === 'open') console.log(chalk.green('✅ Conectado ao WhatsApp!'))
    if (connection === 'close') console.log(chalk.red('❌ Conexão fechou!'))
  })

  sock.ev.on('messages.upsert', async (msg) => {
    const message = msg.messages[0]
    if (!message.message) return

    const from = message.key.remoteJid
    if (!from || from !== allowedGroup) return

    const text =
      message.message.conversation ||
      message.message.extendedTextMessage?.text ||
      message.message.imageMessage?.caption ||
      ''

    // --- Validação para processamento ---
    // Ignora apenas para processar a planilha e Drive
    if ( text.startsWith('[BOT]') ) {
      console.log(chalk.gray('[BOT] Mensagem do bot, ignorando validação/planilha'))
      return
    }

    console.log(chalk.yellow('--------------------'))
    console.log(chalk.magenta('[Text recebido]'), text)

    // --- Data atual ---
    const now = new Date()
    const mes = (now.getMonth() + 1).toString().padStart(2, '0')
    const ano = now.getFullYear().toString()

    // --- Se for imagem ---
    if (message.message.imageMessage) {
      const media = message.message.imageMessage
      const stream = await downloadContentFromMessage(media, 'image')

      if (!fs.existsSync(localFolderPath)) fs.mkdirSync(localFolderPath, { recursive: true })

      // Gera ID único para evitar conflitos de nomes
      const uniqueId = Date.now().toString()
      
      // Define o nome do arquivo baseado no texto
      let localFileName: string
      let driveFileName: string
      
      if (text && text.trim()) {
        // Se há texto, tenta extrair o item para usar no nome
        const parts = text.match(/^([\p{L}\d\s]+?)(?:\s+([\d.,]+))?$/u)
        if (parts) {
          const item = parts[1].trim()
          localFileName = `${mes}_${ano}_${item}_${uniqueId}.jpg`
          driveFileName = `${mes}_${ano}_${item}_${uniqueId}.jpg`
        } else {
          // Texto inválido, usa nome genérico com ID
          localFileName = `${mes}_${ano}_comprovante_${uniqueId}.jpg`
          driveFileName = `${mes}_${ano}_comprovante_${uniqueId}.jpg`
        }
      } else {
        // Sem texto, usa nome genérico com ID
        localFileName = `${mes}_${ano}_comprovante_${uniqueId}.jpg`
        driveFileName = `${mes}_${ano}_comprovante_${uniqueId}.jpg`
      }

      const filename = path.join(localFolderPath, localFileName)
      const buffer: Uint8Array[] = []
      for await (const chunk of stream) buffer.push(chunk)
      fs.writeFileSync(filename, Buffer.concat(buffer))

      console.log(chalk.green(`[Imagem] Salva localmente como: ${localFileName}`))

      // Tenta upload para Drive
      const driveLink = await uploadToDrive(filename, FOLDER_ID, driveFileName)

      // Se tem texto junto com a imagem, processa para planilha
      if (text && text.trim()) {
        // Regex para item e valor opcional
        const parts = text.match(/^([\p{L}\d\s]+?)(?:\s+([\d.,]+))?$/u)
        if (parts) {
          const item = parts[1].trim()
          const valor = parts[2] ? parts[2].replace(',', '.').trim() : ''
          
          await appendRow([item, mes, ano, valor, driveLink || path.resolve(filename)])
          
          if (driveLink) {
            await sock.sendMessage(from, { text: `[BOT] ✅ Imagem e dados registrados na planilha e Drive!` })
          } else {
            await sock.sendMessage(from, { text: `[BOT] ✅ Imagem e dados registrados na planilha! (Drive falhou)` })
          }
        } else {
          if (driveLink) {
            await sock.sendMessage(from, { text: `[BOT] ✅ Imagem salva no Drive! Texto inválido para planilha.` })
          } else {
            await sock.sendMessage(from, { text: `[BOT] ✅ Imagem salva localmente! Texto inválido para planilha.` })
          }
        }
      } else {
        // Apenas imagem sem texto
        if (driveLink) {
          await sock.sendMessage(from, { text: `[BOT] ✅ Imagem salva como: ${localFileName} no Drive!` })
        } else {
          await sock.sendMessage(from, { text: `[BOT] ✅ Imagem salva como: ${localFileName} (apenas local)` })
        }
      }

    } else if (text && text.trim()) {
      // --- Apenas texto ---
      // Regex para item e valor opcional
      const parts = text.match(/^([\p{L}\d\s]+?)(?:\s+([\d.,]+))?$/u)
      if (parts) {
        const item = parts[1].trim()
        const valor = parts[2] ? parts[2].replace(',', '.').trim() : ''
        
        await appendRow([item, mes, ano, valor, ''])
        await sock.sendMessage(from, { text: `[BOT] ✅ Registro de texto adicionado na planilha!` })
      } else {
        await sock.sendMessage(from, { text: `[BOT] ⚠️ Formato inválido. Use: Item ou Item Valor (ex: Aluguel ou Alimentacao 28,80)` })
      }
    }
  })
}

startBot()
