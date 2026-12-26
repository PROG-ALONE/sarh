import bpy,sys,time,os
a=sys.argv[1:]; bpy.ops.wm.open_mainfile(filepath='/home/claude/film/sarh.blend'); s=bpy.context.scene
if a[0]=='one':
    s.render.resolution_percentage=int(a[1])
    for f in map(int,a[2:]):
        s.frame_set(f); s.render.filepath=f'/home/claude/film/t{f:03d}.jpg'; t=time.time(); bpy.ops.render.render(write_still=True); print('FR',f,round(time.time()-t,1),flush=True)
else:
    os.makedirs('/home/claude/film/fr',exist_ok=True)
    for f in range(int(a[1]),int(a[2])+1):
        p=f'/home/claude/film/fr/{f:04d}.jpg'
        if os.path.exists(p): continue
        s.frame_set(f); s.render.filepath=p[:-4]+'.tmp.jpg'; bpy.ops.render.render(write_still=True); os.rename(p[:-4]+'.tmp.jpg',p); print('FR',f,flush=True)
