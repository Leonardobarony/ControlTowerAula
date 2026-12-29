"""Dá ao robô do app (service principal) leitura só no que as telas usam.

Rode depois de criar o app e sempre que a permissão sumir:
    python scripts/conceder_acesso.py

Só biblioteca padrão. Usa o CLI da Databricks, já autenticado.
"""
import json
import subprocess
import sys

PROFILE = "barony_free_edition"
APP = "farol-vendas-qualidade"
WAREHOUSE = "fb882ab40e29c502"
CATALOGO = "fde_desafio"
SCHEMA = f"{CATALOGO}.gold"
# Nada de SELECT no schema inteiro: só estes dois objetos.
OBJETOS = [f"{SCHEMA}.receita_cliente_mensal", f"{SCHEMA}.mv_receita_meta"]


def cli(*args: str) -> dict:
    r = subprocess.run(
        ["databricks", *args, "--profile", PROFILE, "-o", "json"],
        capture_output=True, text=True, encoding="utf-8",
    )
    if r.returncode != 0:
        sys.exit(f"Erro no CLI: {r.stderr.strip()}")
    return json.loads(r.stdout)


def sql(comando: str) -> list:
    corpo = {"warehouse_id": WAREHOUSE, "statement": comando, "wait_timeout": "50s"}
    r = cli("api", "post", "/api/2.0/sql/statements", "--json", json.dumps(corpo))
    if r["status"]["state"] != "SUCCEEDED":
        sys.exit(f"Falhou: {comando}\n{r['status']}")
    return r.get("result", {}).get("data_array", [])


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    robo = cli("apps", "get", APP)["service_principal_client_id"]
    sql(f"GRANT USE CATALOG ON CATALOG {CATALOGO} TO `{robo}`")
    sql(f"GRANT USE SCHEMA ON SCHEMA {SCHEMA} TO `{robo}`")
    for objeto in OBJETOS:
        sql(f"GRANT SELECT ON TABLE {objeto} TO `{robo}`")

    faltando = []
    for objeto in OBJETOS:
        permissoes = [linha for linha in sql(f"SHOW GRANTS `{robo}` ON TABLE {objeto}") if linha[2] == "TABLE"]
        print(objeto, "->", [linha[1] for linha in permissoes])
        if not any(linha[1] == "SELECT" for linha in permissoes):
            faltando.append(objeto)
    if faltando:
        sys.exit(f"O robô continua sem leitura em: {', '.join(faltando)}")


if __name__ == "__main__":
    main()
