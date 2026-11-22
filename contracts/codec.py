"""ResearchCanonical/1: strict bounded JSON, integer numbers, preserved Unicode.

Keys sort by UTF-16 code units in both languages. Finance uses decimal strings.
No float coercion or legacy snapshot rehashing is performed.
"""
import hashlib,json,re
MAX_BYTES=256*1024
MAX_INTEGER=9007199254740991
FORBIDDEN={'__proto__','prototype','constructor'}
class ContractError(ValueError):pass

def _pairs(pairs):
 out={}
 for k,v in pairs:
  if k in out:raise ContractError('DUPLICATE_KEY')
  out[k]=v
 return out

def _reject(_):raise ContractError('NON_INTEGER_OR_NONFINITE_NUMBER')
def _checked(value,depth=0):
 if depth>32:raise ContractError('DEPTH_LIMIT')
 if value is None or type(value) is bool:return value
 if type(value) is int:
  if abs(value)>MAX_INTEGER:raise ContractError('INTEGER_BOUND')
  return value
 if type(value) is str:
  try:raw=value.encode('utf8')
  except UnicodeError as e:raise ContractError('INVALID_UNICODE') from e
  if len(raw)>MAX_BYTES:raise ContractError('STRING_LIMIT')
  return value
 if type(value) is list:
  if len(value)>128:raise ContractError('ARRAY_LIMIT')
  return [_checked(v,depth+1) for v in value]
 if type(value) is dict:
  if len(value)>64 or any(type(k) is not str or k in FORBIDDEN for k in value):raise ContractError('OBJECT_KEYS')
  for k in value:_checked(k,depth+1)
  return {k:_checked(value[k],depth+1) for k in sorted(value,key=lambda x:x.encode('utf-16be'))}
 raise ContractError('UNSUPPORTED_SCALAR')

def canonical(value):
 raw=json.dumps(_checked(value),ensure_ascii=False,separators=(',',':'),allow_nan=False).encode('utf8')
 if len(raw)>MAX_BYTES:raise ContractError('BODY_LIMIT')
 return raw

def digest(value):return hashlib.sha256(canonical(value)).hexdigest()
def loads(raw):
 if type(raw) is str:
  try:raw=raw.encode('utf8')
  except UnicodeError as e:raise ContractError('INVALID_UNICODE') from e
 if type(raw) is not bytes or len(raw)>MAX_BYTES:raise ContractError('BODY_LIMIT')
 try:value=json.loads(raw.decode('utf8'),object_pairs_hook=_pairs,parse_float=_reject,parse_constant=_reject)
 except (UnicodeError,ValueError) as e:raise ContractError(str(e)) from e
 return _checked(value)
def decimal(value):
 if type(value) is not str or not re.fullmatch(r'-?(0|[1-9][0-9]{0,17})(\.[0-9]{1,18})?',value):raise ContractError('DECIMAL_STRING_REQUIRED')
 return value
