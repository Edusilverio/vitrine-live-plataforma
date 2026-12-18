// Gera o hash bcrypt de uma senha para VL_ADMIN_SENHA_HASH (em base64, porque o
// carregador de .env do Next expande "$" e o hash bcrypt é cheio de "$").
// Uso: npm run senha -- "minha senha"   (sem argumento, gera uma senha aleatória)
import bcrypt from "bcryptjs";
import crypto from "node:crypto";

const senha = process.argv[2] || crypto.randomBytes(9).toString("base64url");
const hash = bcrypt.hashSync(senha, 12);
if (!process.argv[2]) console.log(`Senha gerada: ${senha}`);
console.log(`VL_ADMIN_SENHA_HASH=${Buffer.from(hash).toString("base64")}`);
