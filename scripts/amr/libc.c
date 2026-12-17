/*
 * The C library the AMR codec needs, and nothing else: there is no libc in a
 * bare WebAssembly module, and the codec asks for five functions.
 *
 * malloc() only ever moves forward and free() does nothing. That is safe here
 * because src/lib/amr/amrCodec.js makes a new instance of the module for every
 * file and drops it afterwards, so all the memory goes at once.
 */
#include <stddef.h>
#include <stdint.h>

#define WASM_PAGE_BYTES 65536
#define ALIGN_BYTES 16

extern unsigned char __heap_base; /* set by the linker: first byte after data and stack */

static size_t heap_top = 0;

void *malloc(size_t size) {
  if (!heap_top) heap_top = (size_t)&__heap_base;
  size_t start = (heap_top + ALIGN_BYTES - 1) & ~(size_t)(ALIGN_BYTES - 1);
  size_t end = start + size;
  if (end < start) return NULL; /* the size wrapped around */

  size_t have = __builtin_wasm_memory_size(0) * WASM_PAGE_BYTES;
  if (end > have) {
    size_t pages = (end - have + WASM_PAGE_BYTES - 1) / WASM_PAGE_BYTES;
    if (__builtin_wasm_memory_grow(0, pages) == (size_t)-1) return NULL;
  }
  heap_top = end;
  return (void *)start;
}

void free(void *ptr) { (void)ptr; }

void *memset(void *dest, int value, size_t count) {
  unsigned char *d = dest;
  while (count--) *d++ = (unsigned char)value;
  return dest;
}

void *memcpy(void *dest, const void *src, size_t count) {
  unsigned char *d = dest;
  const unsigned char *s = src;
  while (count--) *d++ = *s++;
  return dest;
}

void *memmove(void *dest, const void *src, size_t count) {
  unsigned char *d = dest;
  const unsigned char *s = src;
  if (d < s) {
    while (count--) *d++ = *s++;
    return dest;
  }
  while (count--) d[count] = s[count];
  return dest;
}
