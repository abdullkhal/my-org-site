(() => {
  const form = document.querySelector('form[action="/photo"][data-edge]');
  if (!form) return;
  let ready = false;
  form.addEventListener("submit", async (e) => {
    if (ready) return;
    e.preventDefault();
    const input = form.querySelector('input[type="file"]'),
      file = input.files[0];
    try {
      if (
        !file ||
        file.size > 5000000 ||
        !["image/jpeg", "image/webp", "image/png"].includes(file.type)
      )
        throw Error();
      const bitmap = await createImageBitmap(file);
      if (
        bitmap.width * bitmap.height > 20000000 ||
        Math.min(bitmap.width, bitmap.height) < 96
      )
        throw Error();
      const canvas = document.createElement("canvas");
      for (const [w, h, quality] of [
        [1440, 1080, 0.79],
        [1000, 800, 0.68],
      ]) {
        const scale = Math.min(w / bitmap.width, h / bitmap.height, 1);
        canvas.width = Math.floor(bitmap.width * scale);
        canvas.height = Math.floor(bitmap.height * scale);
        const ctx = canvas.getContext("2d", { alpha: false });
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const webp = await new Promise((r) =>
          canvas.toBlob(r, "image/webp", quality),
        );
        if (webp?.type === "image/webp" && webp.size <= 350000) {
          bitmap.close();
          const transfer = new DataTransfer();
          transfer.items.add(
            new File([webp], "photo.webp", { type: "image/webp" }),
          );
          input.files = transfer.files;
          ready = true;
          form.requestSubmit();
          return;
        }
      }
      throw Error();
    } catch {
      input.setCustomValidity(
        "Choose a smaller image, at least 96 px on each side, in a browser that supports WebP encoding.",
      );
      input.reportValidity();
    }
  });
  form.addEventListener("change", () => {
    ready = false;
    form.querySelector("[type=file]").setCustomValidity("");
  });
})();
