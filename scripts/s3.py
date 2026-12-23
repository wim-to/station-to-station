import pyarrow.fs as fs, os, sys
from urllib.parse import urlparse
def S():
    p=urlparse(os.environ['HTTPS_PROXY']); o={'scheme':p.scheme,'host':p.hostname,'port':p.port}
    if p.username:o.update(username=p.username,password=p.password)
    return fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=o,tls_ca_file_path=os.path.expanduser('~/.ccr/ca-bundle.crt'))
