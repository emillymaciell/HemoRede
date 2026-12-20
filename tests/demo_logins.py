"""Identificadores locais das contas do roteiro de teste."""
CONTAS = {
    "brotas": "brotas@hemocentro",
    "norte": "norte@hemocentro",
    "destino": "suburbio@hospital",
    "sul": "robertosantos@hospital",
}


def email_demo(nome):
    return CONTAS.get(nome, f"{nome}@demo.test")