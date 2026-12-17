/* The little of <string.h> the AMR codec uses. Defined in ../libc.c. */
#ifndef AMR_SHIM_STRING_H
#define AMR_SHIM_STRING_H

#include <stddef.h>

void *memset(void *dest, int value, size_t count);
void *memcpy(void *dest, const void *src, size_t count);
void *memmove(void *dest, const void *src, size_t count);

#endif
