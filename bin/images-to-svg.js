#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { Command } from "commander";
import pc from "picocolors";
import sharp from "sharp";
import { optimize } from "svgo";

const require = createRequire(import.meta.url);
const potrace = require("potrace");

const VALID_EXTENSIONS = new Set([".png", ".jpg", ".jpeg"]);

function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(2)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

function getPercentReduction(originalBytes, optimizedBytes) {
  if (originalBytes <= 0) return "0.00";
  return (((originalBytes - optimizedBytes) / originalBytes) * 100).toFixed(2);
}

async function pathExists(targetPath) {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

function isValidImageFile(filePath) {
  return VALID_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

async function collectImageFiles(targetPath) {
  const stats = await fs.stat(targetPath);

  if (stats.isFile()) {
    if (!isValidImageFile(targetPath)) {
      throw new Error(
        `Format tidak didukung: ${targetPath}. Gunakan .png, .jpg, atau .jpeg`
      );
    }
    return [targetPath];
  }

  if (!stats.isDirectory()) {
    throw new Error(`Path bukan file/folder valid: ${targetPath}`);
  }

  const entries = await fs.readdir(targetPath, { withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(targetPath, entry.name))
    .filter((file) => isValidImageFile(file));

  return files;
}

async function preprocessWithSharp(filePath) {
  return sharp(filePath)
    .grayscale()
    .normalize()
    .threshold(140)
    .png()
    .toBuffer();
}

function traceWithPotrace(imageBuffer) {
  return new Promise((resolve, reject) => {
    potrace.trace(
      imageBuffer,
      {
        color: "black",
        background: "transparent"
      },
      (err, svg) => {
        if (err) {
          reject(err);
          return;
        }
        resolve(svg);
      }
    );
  });
}

async function convertImageFile(filePath) {
  const sourceStats = await fs.stat(filePath);
  const outputPath = path.join(
    path.dirname(filePath),
    `${path.parse(filePath).name}.svg`
  );

  console.log(pc.cyan(`Memproses gambar: ${filePath}`));

  const preprocessedBuffer = await preprocessWithSharp(filePath);
  const rawSvg = await traceWithPotrace(preprocessedBuffer);
  const optimizedResult = optimize(rawSvg, {
    path: outputPath,
    multipass: true
  });

  if (!optimizedResult.data) {
    throw new Error("SVGO gagal menghasilkan output SVG.");
  }

  await fs.writeFile(outputPath, optimizedResult.data, "utf8");
  const outputStats = await fs.stat(outputPath);
  const reduction = getPercentReduction(sourceStats.size, outputStats.size);

  console.log(pc.green("Sukses konversi"));
  console.log(`- Source : ${filePath}`);
  console.log(`- Output : ${outputPath}`);
  console.log(
    `- Ukuran : ${formatBytes(sourceStats.size)} -> ${formatBytes(outputStats.size)} (${reduction}% lebih kecil)`
  );
}

async function runConvert(targetPath) {
  const absolutePath = path.resolve(targetPath);

  if (!(await pathExists(absolutePath))) {
    throw new Error(`Path tidak ditemukan: ${absolutePath}`);
  }

  const files = await collectImageFiles(absolutePath);
  if (files.length === 0) {
    throw new Error("Tidak ada file .png/.jpg/.jpeg yang ditemukan.");
  }

  let successCount = 0;
  let failedCount = 0;

  for (const filePath of files) {
    try {
      await convertImageFile(filePath);
      successCount += 1;
    } catch (error) {
      failedCount += 1;
      console.error(pc.red(`Gagal memproses: ${filePath}`));
      console.error(pc.red(`Alasan: ${error.message}`));
    }
  }

  console.log("");
  console.log(pc.bold("Ringkasan"));
  console.log(`- Berhasil: ${successCount}`);
  console.log(`- Gagal   : ${failedCount}`);
}

const program = new Command();

program
  .name("images-to-svg")
  .description("Konversi gambar PNG/JPG/JPEG menjadi SVG.")
  .version("1.0.0");

program
  .command("convert")
  .description("Konversi 1 file atau semua file gambar dalam 1 folder.")
  .argument("<file-path>", "Path ke file atau folder input")
  .action(async (filePath) => {
    try {
      await runConvert(filePath);
    } catch (error) {
      console.error(pc.red(error.message));
      process.exitCode = 1;
    }
  });

program.parseAsync(process.argv);
