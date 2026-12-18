// Comandos que piden confirmación antes de ejecutarse en la terminal de Matrix.
export const DANGEROUS = [
  { re: /\brm\s+(-[a-z]*r[a-z]*f|-[a-z]*f[a-z]*r|--recursive\s+--force|-r\s+-f|-f\s+-r)\b[^|;&]*\s(\/|~|\*|\/\*|\/(etc|usr|var|home|root|boot|bin|lib|opt)\/?)(\s|$)/i, why: "Borrado recursivo de una carpeta del sistema" },
  { re: /\bmkfs(\.\w+)?\b/i, why: "Formatea un disco" },
  { re: /\bdd\b.*\bof=\/dev\//i, why: "Escribe directamente en un disco" },
  { re: />\s*\/dev\/(sd|nvme|vd|xvd)/i, why: "Sobrescribe un disco" },
  { re: /\b(shutdown|poweroff|halt|reboot)\b|\binit\s+[06]\b|\bsystemctl\s+(poweroff|reboot|halt)\b/i, why: "Apaga o reinicia el servidor" },
  { re: /:\(\)\s*\{\s*:\|:&\s*\};:/, why: "Fork bomb" },
  { re: /\bchmod\s+(-R\s+)?[0-7]*777\s+\/(\s|$)/i, why: "Permisos 777 en la raíz" },
  { re: /\bchown\s+-R\b.*\s\/(\s|$)/i, why: "Cambia el dueño de todo el sistema" },
  { re: /\b(iptables\s+-F|ufw\s+disable|firewall-cmd\s+--panic-off|systemctl\s+stop\s+(firewalld|ufw|sshd?))\b/i, why: "Desactiva el firewall o SSH" },
  { re: /\b(userdel|deluser)\b|\bpasswd\s+root\b/i, why: "Cambia usuarios del sistema" },
  { re: /\bdrop\s+(database|schema)\b/i, why: "Borra una base de datos" },
  { re: /\btruncate\s+table\b/i, why: "Vacía una tabla" },
  { re: /\bcurl\b[^|]*\|\s*(sudo\s+)?(ba|z)?sh\b|\bwget\b[^|]*\|\s*(sudo\s+)?(ba|z)?sh\b/i, why: "Ejecuta un script descargado" },
];

export function checkCommand(line) {
  const cmd = line.trim();
  if (!cmd) return null;
  for (const d of DANGEROUS) if (d.re.test(cmd)) return d.why;
  return null;
}

/**
 * Sigue lo que el usuario escribe para reconocer el comando al pulsar Enter.
 * Es aproximado (no ve el autocompletado del shell) y sirve como red de seguridad, no como control total.
 */
export class LineTracker {
  constructor() {
    this.buf = "";
    this.esc = false;
  }
  /** Devuelve las líneas completas encontradas en `data` y su posición. */
  feed(data) {
    const out = [];
    for (let i = 0; i < data.length; i++) {
      const ch = data[i];
      const code = ch.charCodeAt(0);
      if (this.esc) {
        if (/[A-Za-z~]/.test(ch)) this.esc = false;
        continue;
      }
      if (code === 0x1b) {
        this.esc = true;
        continue;
      }
      if (ch === "\r" || ch === "\n") {
        out.push({ line: this.buf, index: i });
        this.buf = "";
      } else if (code === 0x7f || code === 0x08) this.buf = this.buf.slice(0, -1);
      else if (code === 0x03 || code === 0x15) this.buf = "";
      else if (code === 0x17) this.buf = this.buf.replace(/\S+\s*$/, "");
      else if (code >= 0x20) this.buf += ch;
    }
    return out;
  }
}
