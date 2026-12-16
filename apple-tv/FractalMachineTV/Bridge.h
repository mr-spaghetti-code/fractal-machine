#pragma once
#ifdef __cplusplus
extern "C" {
#endif
void fmChoose(unsigned int seed, float amount, float *workspace);
void *makeFilm(int width, int height);
void freeFilm(void *storage);
void drawFilm(void *storage, const void *frame, unsigned char *pixels, int samples);
#ifdef __cplusplus
}
#endif
