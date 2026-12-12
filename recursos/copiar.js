for (const boton of document.querySelectorAll("[data-copiar]")) {
  boton.addEventListener("click", async () => {
    const origen = document.getElementById(boton.dataset.copiar);
    let ok = true;
    try {
      await navigator.clipboard.writeText(origen.textContent.trim());
    } catch {
      // Sin permiso de portapapeles: seleccionar y copiar a la antigua.
      getSelection().selectAllChildren(origen);
      ok = document.execCommand("copy");
    }
    boton.textContent = ok ? "¡Copiado!" : "Mantené apretado el texto para copiar";
    setTimeout(() => { boton.textContent = "Copiar"; }, 2000);
  });
}
