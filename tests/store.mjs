export class MemoryStore {
 constructor(){this.data=null;this.etag=null;this.revision=0}
 async getWithMetadata(){return this.data===null?null:{data:JSON.parse(this.data),etag:this.etag}}
 async set(key,value,opts={}){if(opts.onlyIfNew&&this.data!==null||opts.onlyIfMatch&&opts.onlyIfMatch!==this.etag)return {modified:false};this.data=value;this.etag='rev-'+(++this.revision);return {modified:true,etag:this.etag}}
}
