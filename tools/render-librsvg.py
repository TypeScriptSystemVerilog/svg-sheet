# Render an SVG with librsvg (through ctypes) to PNG and PDF, the way non-browser converters do.
import ctypes as C, sys
rsvg, cairo = C.CDLL('librsvg-2.so.2'), C.CDLL('libcairo.so.2')
class Rect(C.Structure): _fields_ = [(k, C.c_double) for k in ('x', 'y', 'width', 'height')]
rsvg.rsvg_handle_new_from_file.restype = C.c_void_p
rsvg.rsvg_handle_new_from_file.argtypes = [C.c_char_p, C.c_void_p]
rsvg.rsvg_handle_get_intrinsic_size_in_pixels.argtypes = [C.c_void_p, C.c_void_p, C.c_void_p]
rsvg.rsvg_handle_render_document.argtypes = [C.c_void_p, C.c_void_p, C.c_void_p, C.c_void_p]
for f in ('cairo_pdf_surface_create', 'cairo_image_surface_create', 'cairo_create'): getattr(cairo, f).restype = C.c_void_p
cairo.cairo_pdf_surface_create.argtypes = [C.c_char_p, C.c_double, C.c_double]
cairo.cairo_image_surface_create.argtypes = [C.c_int, C.c_int, C.c_int]
for f in ('cairo_create', 'cairo_destroy', 'cairo_surface_finish', 'cairo_surface_destroy'): getattr(cairo, f).argtypes = [C.c_void_p]
cairo.cairo_surface_write_to_png.argtypes = [C.c_void_p, C.c_char_p]
src, png, pdf = sys.argv[1:4]
err = C.c_void_p()
h = rsvg.rsvg_handle_new_from_file(src.encode(), C.byref(err))
assert h, 'librsvg could not load the file'
w, hh = C.c_double(), C.c_double()
rsvg.rsvg_handle_get_intrinsic_size_in_pixels(h, C.byref(w), C.byref(hh))
r = Rect(0, 0, w.value, hh.value)
for surf, out in ((cairo.cairo_image_surface_create(0, int(w.value), int(hh.value)), png), (cairo.cairo_pdf_surface_create(pdf.encode(), w.value, hh.value), None)):
    cr = cairo.cairo_create(surf)
    ok = rsvg.rsvg_handle_render_document(h, cr, C.byref(r), C.byref(err))
    assert ok, 'librsvg failed to render'
    if out: cairo.cairo_surface_write_to_png(surf, out.encode())
    cairo.cairo_destroy(cr); cairo.cairo_surface_finish(surf); cairo.cairo_surface_destroy(surf)
print(f'rendered {w.value:g} x {hh.value:g}')
