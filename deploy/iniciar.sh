#!/bin/sh
# Sobe o Caddy. No painel (APP=vmob-painel), exige a senha extra e falha fechado:
# sem PAINEL_USUARIO e PAINEL_SENHA o contêiner não sobe, em vez de abrir o painel sem senha.
set -e

if [ "$VMOB_APP" = "vmob-painel" ]; then
  if [ -z "$PAINEL_USUARIO" ] || [ -z "$PAINEL_SENHA" ]; then
    echo "Painel sem senha extra: defina PAINEL_USUARIO e PAINEL_SENHA no EasyPanel (Environment)." >&2
    exit 1
  fi
  if [ "${#PAINEL_SENHA}" -lt 12 ]; then
    echo "PAINEL_SENHA precisa ter pelo menos 12 caracteres." >&2
    exit 1
  fi
  PAINEL_SENHA_HASH="$(caddy hash-password --plaintext "$PAINEL_SENHA")"
  export PAINEL_SENHA_HASH
  unset PAINEL_SENHA
fi

exec caddy run --config /etc/caddy/Caddyfile --adapter caddyfile
