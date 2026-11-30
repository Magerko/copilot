import { extract, type ExtractJob } from './extract'

// The entry point of the utility process: it parses the one document it is given, and the app kills it afterwards.
process.parentPort.once('message', (e) => {
  void extract(e.data as ExtractJob).then((result) => process.parentPort.postMessage(result))
})
