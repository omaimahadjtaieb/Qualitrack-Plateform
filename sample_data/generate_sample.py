"""Génère des fichiers de démonstration avec anomalies injectées.

Usage : python generate_sample.py [nb_lignes]   (défaut 50000)
Produit produits_<n>.csv et produits_<n>.xlsx dans ce dossier.
"""
import random
import sys
from pathlib import Path

import pandas as pd

n = int(sys.argv[1]) if len(sys.argv) > 1 else 50_000
rng = random.Random(42)
rows = []
for i in range(1, n + 1):
    price = round(rng.uniform(5, 500), 2)
    qty = rng.randint(1, 200)
    quality = rng.choice(["Conforme", "Conforme", "Conforme", "Non conforme", "À vérifier"])
    r = rng.random()
    if r < 0.02: price = -abs(price)            # prix négatif
    elif r < 0.04: qty = 0                      # quantité nulle
    elif r < 0.06: price = ""                   # champ manquant
    elif r < 0.07: qty = "abc"                  # format invalide
    elif r < 0.08: quality = "Inconnu"          # valeur incohérente
    rows.append([i, f"Produit {i % 4000}", price, qty, quality])
df = pd.DataFrame(rows, columns=["ID", "Produit", "Prix", "Quantité", "Qualité"])
dups = df.sample(frac=0.01, random_state=1).copy()
dups["ID"] = range(n + 1, n + 1 + len(dups))     # doublons (même contenu, autre ID)
df = pd.concat([df, dups], ignore_index=True)
out = Path(__file__).parent
df.to_csv(out / f"produits_{n}.csv", index=False)
df.to_excel(out / f"produits_{n}.xlsx", index=False)
print(f"{len(df)} lignes écrites dans {out}")
