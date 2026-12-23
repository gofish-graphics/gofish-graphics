out = io.open("kp.jsonl", "w")
local G, D, L, P = node.id("glue"), node.id("disc"), node.id("glyph"), node.id("penalty")
local function wd(h) if h then return (node.dimensions(h)) else return 0 end end
local function glyphs(h) local n = 0 for x in node.traverse(h) do if x.id == L then n = n + 1 elseif x.id == D and x.replace then n = n + glyphs(x.replace) end end return n end
local cur
function dump(head)
  local segs, gaps, w, bad = {}, {}, 0, 0
  local last = node.tail(head)
  for x in node.traverse(head) do
    if x.id == G then
      if x.stretch_order > 0 then else
      segs[#segs + 1] = w; w = 0
      gaps[#gaps + 1] = string.format("[%d,%d,%d]", x.width, x.stretch, x.shrink) end
    elseif x.id == D then
      if x.subtype > 3 then bad = 1 end
      segs[#segs + 1] = w; w = 0
      gaps[#gaps + 1] = string.format("[%d,%d,%d,%d]", wd(x.pre), wd(x.post), wd(x.replace), x.penalty)
    elseif x.id == P then
    elseif x.id == L or x.id == node.id("kern") or x.id == node.id("hlist") then w = w + (x.width or x.kern) end
  end
  segs[#segs + 1] = w
  cur = string.format('"room":%d,"bad":%d,"segs":[%s],"gaps":[%s]', tex.hsize, bad, table.concat(segs, ","), table.concat(gaps, ","))
  return true
end
function done(head)
  local ls = {}
  for x in node.traverse_id(node.id("hlist"), head) do
    local sh = 0 for g in node.traverse_id(G, x.list) do sh = sh + g.shrink end
    ls[#ls + 1] = string.format("[%d,%d]", (node.dimensions(x.list)), sh)
  end
  out:write("{", cur, ',"lines":[', table.concat(ls, ","), "]}", string.char(10))
  return true
end
callback.register("pre_linebreak_filter", dump)
callback.register("post_linebreak_filter", done)
local n = 0
for line in io.lines("paras.txt") do
  local w, t = line:match("^(%S+) (.*)$")
  n = n + 1
  tex.print("\\hsize=" .. w .. "pt\\directlua{texio.write_nl('log','PARA " .. n .. "')}" .. "\\setbox0=\\vbox{" .. t .. "\\par}")
end
