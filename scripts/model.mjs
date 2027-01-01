import {spawn} from "node:child_process";
import {createHash, randomUUID} from "node:crypto";
import {createReadStream} from "node:fs";
import {copyFile, mkdir, readFile, rename, rm, stat, writeFile} from "node:fs/promises";
import {createServer} from "node:net";
import {homedir, release, totalmem} from "node:os";
import {join} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import {once} from "node:events";

const host = "127.0.0.1";
const runtimeName = "llama-b8157";
const assets = [
  {
    name:runtimeName + ".tar.gz", size:30_667_797,
    url:"https://github.com/ggml-org/llama.cpp/releases/download/b8157/llama-b8157-bin-macos-arm64.tar.gz",
    sha:"97ce5a560a2813aaaa24ff84e329c4714e47024bfae538e5dbbd790493ee60a7"
  },
  {
    name:"qwen2.5-1.5b-instruct-q4_k_m.gguf", size:1_117_320_736,
    url:"https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/dd26da440ef0330c47919d1ecae0966d24022222/qwen2.5-1.5b-instruct-q4_k_m.gguf?download=true",
    sha:"6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e"
  }
];
const totalBytes = assets.reduce((sum, asset) => sum + asset.size, 0);
const cacheRoot = join(homedir(), "Library", "Application Support", "UNAI", "Genesis");
const supportedMac = process.platform === "darwin" && process.arch === "arm64" &&
  Number(release().split(".")[0]) >= 23 && totalmem() >= 8 * 1024 ** 3;

const fileSize = async file => (await stat(file).catch(() => null))?.size ?? 0;

async function verified(file, asset) {
  if (await fileSize(file) !== asset.size) return false;
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest("hex") === asset.sha;
}

function run(binary, args, signal) {
  return new Promise((resolve, reject) => {
    const child = spawn(binary,args,{stdio:"ignore",signal});
    child.once("error",reject);
    child.once("close",code => code === 0 ? resolve() : reject(Error("Local setup command failed.")));
  });
}

async function freePort() {
  const socket = createServer().listen(0,host);
  await once(socket,"listening");
  const {port} = socket.address();
  await new Promise(resolve => socket.close(resolve));
  return port;
}

export function createModelManager({root = cacheRoot, supported = supportedMac} = {}) {
  const lifetime = new AbortController();
  const cached = assets.map(asset => join(root,asset.name));
  let installation;
  let starting;
  let child;
  let running;
  let setupError = "";
  let verifiedCache = false;
  let activeProgressFiles = cached.map(file => file + ".part");

  async function status() {
    if (!supported) return {state:"unsupported"};
    const existing = await Promise.all(cached.map(fileSize));
    const partial = await Promise.all(activeProgressFiles.map(fileSize));
    const received = assets.reduce((sum,asset,i) => sum + Math.min(asset.size, Math.max(existing[i],partial[i])),0);
    const hasCache = assets.every((asset,i) => existing[i] === asset.size);
    const state = installation ? "downloading" : starting ? "starting" : running ? "ready" :
      setupError ? "error" : hasCache ? "cached" : "missing";
    return {state, received, total:totalBytes, error:setupError};
  }

  async function install(sources) {
    await mkdir(root,{recursive:true,mode:0o700});
    // A computed destination contains only pinned asset names. One process owns the partials at a time.
    const lock = join(root,".setup-lock");
    try {
      await mkdir(lock);
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      const owner = Number(await readFile(join(lock,"pid"),"utf8").catch(() => ""));
      let stale = false;
      if (owner > 0) {
        try { process.kill(owner,0); } catch (probe) { stale = probe.code === "ESRCH"; }
      } else {
        stale = Date.now() - (await stat(lock)).mtimeMs > 30_000;
      }
      if (!stale) throw Error("Another UNAI setup is using this cache. Close it and retry.");
      const abandoned = lock + "-" + randomUUID();
      await rename(lock,abandoned);
      await rm(abandoned,{recursive:true,force:true});
      await mkdir(lock);
    }
    try {
      await writeFile(join(lock,"pid"),String(process.pid));
      for (const [i, asset] of assets.entries()) {
        const file = cached[i];
        if (await verified(file,asset)) continue;
        const partial = activeProgressFiles[i];
        if (sources) {
          await copyFile(sources[i],partial);
        } else if (await fileSize(partial) !== asset.size) {
          await run("/usr/bin/curl", [
            "-q", "--fail", "--silent", "--show-error", "--location", "--proto", "=https",
            "--proto-redir", "=https", "--connect-timeout", "20", "--speed-time", "90",
            "--speed-limit", "1024", "--continue-at", "-", "--output", partial, asset.url
          ],lifetime.signal);
        }
        if (!await verified(partial,asset)) {
          await rm(partial,{force:true});
          throw Error("A downloaded file failed verification. Retry the setup.");
        }
        await rename(partial,file);
      }
      verifiedCache = true;
    } finally {
      await rm(lock,{recursive:true,force:true});
    }
  }

  function begin(sources) {
    if (!supported || starting || running || installation) return false;
    setupError = "";
    activeProgressFiles = cached.map(file => file + (sources ? ".import" : ".part"));
    installation = install(sources).catch(error => {
      setupError = error.message === "Local setup command failed." ?
        "The download stopped. Retry to resume from the cached bytes." : error.code ?
        "UNAI could not write to the model cache. Check disk space and permissions." : error.message;
      throw error;
    }).finally(() => { installation = null; });
    installation.catch(() => {});
    return true;
  }

  async function launch() {
    if (!verifiedCache) {
      for (const [i, asset] of assets.entries()) {
        if (!await verified(cached[i],asset)) {
          setupError = "The cached model files are missing or damaged. Run setup again.";
          throw Error(setupError);
        }
      }
      verifiedCache = true;
    }
    // Extract the verified archive into a private directory for this preview process.
    const launchRoot = join(root,"run-" + randomUUID());
    await mkdir(launchRoot,{mode:0o700});
    try {
      await run("/usr/bin/tar",["-xzf",cached[0],"-C",launchRoot],lifetime.signal);
      const port = await freePort();
      const key = randomUUID();
      const origin = "http://" + host + ":" + port;
      let exited = false;
      const runtimeProcess = spawn(join(launchRoot,runtimeName,"llama-server"),[
        "-m",cached[1],"--host",host,"--port",String(port),"--ctx-size","8192",
        "--parallel","1","--no-webui","--log-disable"
      ],{stdio:"ignore", signal:lifetime.signal, env:{TMPDIR:process.env.TMPDIR, LLAMA_API_KEY:key}});
      child = runtimeProcess;
      const clean = () => {
        exited = true;
        if (child === runtimeProcess) running = null;
        rm(launchRoot,{recursive:true,force:true}).catch(() => {});
      };
      runtimeProcess.once("error",clean);
      runtimeProcess.once("close",clean);
      const deadline = Date.now() + 35_000;
      while (Date.now() < deadline && !exited) {
        const response = await fetch(origin + "/v1/models",{
          headers:{Authorization:"Bearer " + key},
          redirect:"error",signal:AbortSignal.timeout(1_000)
        }).catch(() => null);
        if (response?.ok && !exited) return {url:origin + "/v1/chat/completions", key};
        await delay(250,undefined,{signal:lifetime.signal});
      }
      runtimeProcess.kill();
      throw Error("The on-device runtime could not start.");
    } catch (error) {
      await rm(launchRoot,{recursive:true,force:true});
      throw error;
    }
  }

  return {
    status,
    begin,
    async importFiles(sources) {
      if (!begin(sources)) throw Error("Model setup is unavailable.");
      await installation;
    },
    async connection() {
      if (!supported) throw Error("Local generation requires an Apple silicon Mac with macOS 14+ and 8 GB of memory. Use the brief below.");
      if (installation) throw Error("The local model is downloading. Use the brief below while it finishes.");
      if (running) return running;
      if (!starting) {
        const {state} = await status();
        if (state !== "cached" && state !== "starting") {
          throw Error("Set up the local model to generate here, or use the brief below.");
        }
        starting ??= launch().then(connection => (running = connection)).finally(() => { starting = null; });
      }
      return starting;
    },
    close() {
      lifetime.abort();
    }
  };
}
