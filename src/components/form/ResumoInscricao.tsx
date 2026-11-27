"use client";

import { useEffect, useRef, useState } from "react";
import { Mail, Mars, Phone, Shirt, User, Venus } from "lucide-react";

// "Confira antes de enviar": lê o próprio formulário e mostra o que vai ser
// enviado (nome, e-mail, categoria, WhatsApp, tamanhos e modalidades marcadas).
type Dados = {
  nome: string;
  email: string;
  genero: string;
  fone: string;
  camisa: string;
  short: string;
  modalidades: string[];
};

export default function ResumoInscricao() {
  const ref = useRef<HTMLDivElement>(null);
  const [d, setD] = useState<Dados>({
    nome: "",
    email: "",
    genero: "",
    fone: "",
    camisa: "",
    short: "",
    modalidades: [],
  });

  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const ler = () => {
      const v = (n: string) => (form.elements.namedItem(n) as HTMLInputElement | null)?.value?.trim() ?? "";
      setD({
        nome: v("name"),
        email: v("email"),
        genero: form.querySelector<HTMLInputElement>('input[name="gender"]:checked')?.value ?? "",
        fone: v("phone"),
        camisa: form.querySelector<HTMLInputElement>('input[name="shirtSize"]:checked')?.value ?? "",
        short: form.querySelector<HTMLInputElement>('input[name="shortsSize"]:checked')?.value ?? "",
        modalidades: [...form.querySelectorAll<HTMLInputElement>('input[name="modalidades"]:checked')].map(
          (i) => i.dataset.nome || "",
        ),
      });
    };
    ler();
    form.addEventListener("input", ler);
    form.addEventListener("change", ler);
    return () => {
      form.removeEventListener("input", ler);
      form.removeEventListener("change", ler);
    };
  }, []);

  const linha = "flex items-center gap-2.5 text-sm text-gray-700 dark:text-gray-200";
  return (
    <div ref={ref} className="rounded-2xl border border-gray-100 bg-gray-50/70 p-4 dark:border-white/10 dark:bg-white/5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Confira antes de enviar</p>
      </div>
      <div className="space-y-2">
        <p className={linha}>
          <User size={15} className="flex-none text-gray-400" />
          <span className="min-w-0 truncate font-semibold">{d.nome || "Nome não preenchido"}</span>
        </p>
        {d.email && (
          <p className={linha}>
            <Mail size={15} className="flex-none text-gray-400" />
            <span className="min-w-0 truncate">{d.email}</span>
          </p>
        )}
        <p className={linha}>
          {d.genero === "feminino" ? (
            <Venus size={15} className="flex-none text-pink-500" />
          ) : (
            <Mars size={15} className="flex-none text-unifique-blue" />
          )}
          <span>{d.genero === "feminino" ? "Feminino" : d.genero === "masculino" ? "Masculino" : "Categoria não escolhida"}</span>
        </p>
        {d.fone && (
          <p className={linha}>
            <Phone size={15} className="flex-none text-gray-400" />
            <span>{d.fone}</span>
          </p>
        )}
        <p className={linha}>
          <Shirt size={15} className="flex-none text-gray-400" />
          <span>
            Camisa <strong>{d.camisa || "?"}</strong> · Short <strong>{d.short || "?"}</strong>
          </span>
        </p>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {d.modalidades.length === 0 ? (
          <span className="text-sm text-gray-400">Nenhuma modalidade marcada ainda.</span>
        ) : (
          d.modalidades.map((m) => (
            <span
              key={m}
              className="rounded-full bg-unifique px-2.5 py-1 text-xs font-semibold text-white dark:bg-unifique-blue"
            >
              {m}
            </span>
          ))
        )}
      </div>
    </div>
  );
}
